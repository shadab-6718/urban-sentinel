[CmdletBinding()]
param(
  [string]$ProjectRoot = (Split-Path -Parent $PSScriptRoot),
  [string]$PostgreSqlBin = 'C:\Program Files\PostgreSQL\14\bin'
)

$ErrorActionPreference = 'Stop'

$script:Root = [IO.Path]::GetFullPath($ProjectRoot)
$script:ServerDirectory = Join-Path $script:Root 'server'
$script:PsqlPath = Join-Path $PostgreSqlBin 'psql.exe'
$script:EnvFile = Join-Path $script:ServerDirectory '.env'
$script:GitIgnore = Join-Path $script:Root '.gitignore'

$script:DevDatabase = 'urban_sentinel_dev'
$script:StagingDatabase = 'urban_sentinel_staging'
$script:AppRole = 'urban_sentinel_dev_user'
$script:MigratorRole = 'urban_sentinel_migrator'

$script:CreatedDatabases = New-Object 'System.Collections.Generic.List[string]'
$script:CreatedRoles = New-Object 'System.Collections.Generic.List[string]'
$script:CompletedSteps = New-Object 'System.Collections.Generic.List[string]'
$script:FailureMessage = $null
$script:EnvCreatedByThisRun = $false
$script:EnvWriteCompleted = $false

$oldPgPassword = [Environment]::GetEnvironmentVariable('PGPASSWORD', 'Process')
$adminSecure = $null
$adminPlain = $null
$appPlain = $null
$migratorPlain = $null
$envContent = $null
$envStream = $null

function ConvertFrom-SecureInput {
  param([Parameter(Mandatory = $true)][Security.SecureString]$Value)

  $pointer = [IntPtr]::Zero
  try {
    $pointer = [Runtime.InteropServices.Marshal]::SecureStringToBSTR($Value)
    return [Runtime.InteropServices.Marshal]::PtrToStringBSTR($pointer)
  } finally {
    if ($pointer -ne [IntPtr]::Zero) {
      [Runtime.InteropServices.Marshal]::ZeroFreeBSTR($pointer)
    }
  }
}

function Invoke-Psql {
  param(
    [Parameter(Mandatory = $true)][string]$Database,
    [Parameter(Mandatory = $true)][string]$Sql,
    [switch]$TuplesOnly
  )

  $arguments = @(
    '-X', '-w', '-v', 'ON_ERROR_STOP=1',
    '-h', 'localhost', '-p', '5432',
    '-U', 'postgres', '-d', $Database
  )
  if ($TuplesOnly) {
    $arguments += @('-A', '-t')
  }
  $arguments += @('-c', $Sql)

  $result = @(& $script:PsqlPath @arguments)
  if ($LASTEXITCODE -ne 0) {
    throw "psql command failed for database '$Database'."
  }

  if ($TuplesOnly) {
    return @($result | ForEach-Object { ([string]$_).Trim() } | Where-Object { $_ -ne '' })
  }
}

function Invoke-PsqlAsRole {
  param(
    [Parameter(Mandatory = $true)][string]$Database,
    [Parameter(Mandatory = $true)][string]$Role,
    [Parameter(Mandatory = $true)][string]$Sql
  )

  $arguments = @(
    '-X', '-w', '-v', 'ON_ERROR_STOP=1', '-A', '-t',
    '-h', 'localhost', '-p', '5432',
    '-U', $Role, '-d', $Database, '-c', $Sql
  )
  $result = @(& $script:PsqlPath @arguments)
  if ($LASTEXITCODE -ne 0) {
    throw "Connection or query failed for role '$Role' on '$Database'."
  }

  return @($result | ForEach-Object { ([string]$_).Trim() } | Where-Object { $_ -ne '' })
}

function Get-VerifiedRolePassword {
  param(
    [Parameter(Mandatory = $true)][string]$Role,
    [Parameter(Mandatory = $true)][string]$Database
  )

  $secure = Read-Host "Re-enter the $Role password for hidden connection verification" -AsSecureString
  if ($null -eq $secure -or $secure.Length -eq 0) {
    throw "A password is required for role '$Role'."
  }

  $plain = $null
  $previousPgPassword = [Environment]::GetEnvironmentVariable('PGPASSWORD', 'Process')
  $verified = $false

  try {
    $plain = ConvertFrom-SecureInput -Value $secure
    [Environment]::SetEnvironmentVariable('PGPASSWORD', $plain, 'Process')

    $identity = @(Invoke-PsqlAsRole `
      -Database $Database `
      -Role $Role `
      -Sql 'SELECT current_user || ''|'' || current_database()')

    $verified = (
      $identity.Count -eq 1 -and
      $identity[0] -eq "$Role|$Database"
    )
  } finally {
    [Environment]::SetEnvironmentVariable('PGPASSWORD', $previousPgPassword, 'Process')
    $secure.Dispose()
  }

  if (-not $verified) {
    $plain = $null
    throw "Credential verification failed for role '$Role'."
  }

  return $plain
}

function Configure-RolePassword {
  param([Parameter(Mandatory = $true)][string]$Role)

  Write-Host "At the psql prompt, run: \password $Role"
  Write-Host 'Enter the new password twice at the hidden prompts, then run: \q'

  $psqlProcess = $null
  try {
    $psqlProcess = Start-Process `
      -FilePath $script:PsqlPath `
      -ArgumentList @('-X', '-w', '-U', 'postgres', '-h', 'localhost', '-p', '5432', '-d', 'postgres') `
      -NoNewWindow `
      -Wait `
      -PassThru

    if ($psqlProcess.ExitCode -ne 0) {
      throw "Interactive password setup failed for role '$Role'; the role remains NOLOGIN."
    }
  } finally {
    if ($null -ne $psqlProcess) {
      $psqlProcess.Dispose()
    }
  }

  $passwordSet = @(
    Invoke-Psql -Database 'postgres' -TuplesOnly `
      -Sql "SELECT CASE WHEN rolpassword IS NULL THEN 'false' ELSE 'true' END FROM pg_authid WHERE rolname = '$Role'"
  )
  if ($passwordSet.Count -ne 1 -or $passwordSet[0] -ne 'true') {
    throw "No password was set for '$Role'; the role remains NOLOGIN."
  }

  Invoke-Psql -Database 'postgres' -Sql "ALTER ROLE $Role LOGIN"
  $script:CompletedSteps.Add("Enabled login for $Role after confirming its password is set")

  try {
    $verifiedPassword = Get-VerifiedRolePassword -Role $Role -Database $script:DevDatabase
    if ($verifiedPassword -isnot [string]) {
      throw "Password verification did not return a string for role '$Role'."
    }
    return $verifiedPassword
  } catch {
    Invoke-Psql -Database 'postgres' -Sql "ALTER ROLE $Role NOLOGIN"
    $script:CompletedSteps.Add("Disabled login for $Role after failed verification")
    throw
  }
}

function Add-RecordedGrant {
  param(
    [Parameter(Mandatory = $true)][string]$Database,
    [Parameter(Mandatory = $true)][string]$Sql,
    [Parameter(Mandatory = $true)][string]$Description
  )

  Invoke-Psql -Database $Database -Sql $Sql
  $script:CompletedSteps.Add($Description)
}

try {
  if (-not (Test-Path -LiteralPath $script:Root -PathType Container)) {
    throw "Project root directory not found: $($script:Root)"
  }
  if (-not (Test-Path -LiteralPath $script:ServerDirectory -PathType Container)) {
    throw "Server directory not found: $($script:ServerDirectory)"
  }
  if (-not (Test-Path -LiteralPath $script:PsqlPath -PathType Leaf)) {
    throw "psql.exe was not found at '$($script:PsqlPath)'."
  }
  $clientVersion = (& $script:PsqlPath --version 2>$null)
  if ($LASTEXITCODE -ne 0 -or $clientVersion -notmatch 'psql \(PostgreSQL\) 14\.') {
    throw "PostgreSQL 14 psql is required. Detected client version: $clientVersion"
  }
  if (-not (Test-Path -LiteralPath $script:GitIgnore -PathType Leaf)) {
    throw '.gitignore was not found.'
  }
  if (Test-Path -LiteralPath $script:EnvFile) {
    throw 'server/.env already exists. It will not be overwritten; no setup changes were made.'
  }
  if (-not (Select-String -LiteralPath $script:GitIgnore -Pattern '^\s*server/\.env\s*$' -Quiet)) {
    throw 'server/.env is not explicitly ignored by .gitignore; no setup changes were made.'
  }

  $adminSecure = Read-Host 'Enter PostgreSQL administrator password (hidden input)' -AsSecureString
  if ($null -eq $adminSecure -or $adminSecure.Length -eq 0) {
    throw 'An administrator password is required.'
  }
  $adminPlain = ConvertFrom-SecureInput -Value $adminSecure
  [Environment]::SetEnvironmentVariable('PGPASSWORD', $adminPlain, 'Process')

  $serverVersion = @(
    Invoke-Psql -Database 'postgres' -TuplesOnly `
      -Sql "SELECT current_setting('server_version_num')"
  )
  $serverVersionNumber = 0
  if (
    $serverVersion.Count -ne 1 -or
    -not [int]::TryParse($serverVersion[0], [ref]$serverVersionNumber) -or
    $serverVersionNumber -lt 140000 -or
    $serverVersionNumber -ge 150000
  ) {
    throw 'The PostgreSQL server must be version 14; no database setup changes were made.'
  }
  $postgisAvailable = @(
    Invoke-Psql -Database 'postgres' -TuplesOnly `
      -Sql "SELECT CASE WHEN EXISTS (SELECT 1 FROM pg_available_extensions WHERE name = 'postgis') THEN 'true' ELSE 'false' END"
  )
  if ($postgisAvailable.Count -eq 1 -and $postgisAvailable[0] -eq 'true') {
    Write-Host 'PostGIS package is available. An administrator must install the extension in the development database before Prisma migrations.'
  } else {
    Write-Host 'PostGIS package is not available to this PostgreSQL server. Prisma migrations requiring geometry remain blocked until an administrator provisions PostGIS.'
  }

  $existingDatabases = @(
    Invoke-Psql -Database 'postgres' -TuplesOnly `
      -Sql 'SELECT datname FROM pg_database WHERE datistemplate = false ORDER BY datname'
  )

  if ($existingDatabases -contains $script:DevDatabase) {
    $databaseDetails = @(
      Invoke-Psql -Database 'postgres' -TuplesOnly `
        -Sql "SELECT 'owner=' || pg_get_userbyid(datdba) || '; acl=' || COALESCE(array_to_string(datacl, ','), '<default>') FROM pg_database WHERE datname = '$($script:DevDatabase)'"
    )
    throw "Existing development database detected ($($databaseDetails -join '; ')). To preserve its ACLs and objects, this script stops before creating databases or roles, granting privileges, or writing .env."
  }

  $existingRoles = @(
    Invoke-Psql -Database 'postgres' -TuplesOnly `
      -Sql "SELECT rolname FROM pg_roles WHERE rolname IN ('$($script:AppRole)', '$($script:MigratorRole)') ORDER BY rolname"
  )
  if ($existingRoles.Count -gt 0) {
    throw "Role-name collision detected ($($existingRoles -join ', ')). Existing roles were not changed; setup stopped before database or ACL changes."
  }

  foreach ($database in @($script:DevDatabase, $script:StagingDatabase)) {
    if ($existingDatabases -contains $database) {
      Write-Host "Already exists; left unchanged: $database"
      continue
    }

    Invoke-Psql -Database 'postgres' -Sql "CREATE DATABASE $database"
    $script:CreatedDatabases.Add($database)

    Add-RecordedGrant -Database 'postgres' `
      -Sql "REVOKE CONNECT, TEMPORARY ON DATABASE $database FROM PUBLIC" `
      -Description "Restricted default database access on newly created $database"

    Add-RecordedGrant -Database $database `
      -Sql 'REVOKE CREATE ON SCHEMA public FROM PUBLIC' `
      -Description "Restricted public-schema CREATE on newly created $database"
  }

  if ($postgisAvailable.Count -eq 1 -and $postgisAvailable[0] -eq 'true') {
    foreach ($database in $script:CreatedDatabases) {
      $postgisInstalled = @(
        Invoke-Psql -Database $database -TuplesOnly `
          -Sql "SELECT CASE WHEN EXISTS (SELECT 1 FROM pg_extension WHERE extname = 'postgis') THEN 'true' ELSE 'false' END"
      )
      if ($postgisInstalled.Count -eq 1 -and $postgisInstalled[0] -eq 'true') {
        Write-Host "PostGIS is already installed in newly created database $database."
        continue
      }

      Add-RecordedGrant -Database $database `
        -Sql 'CREATE EXTENSION postgis' `
        -Description "Installed PostGIS in newly created database $database as the administrator"
    }
  }

  Invoke-Psql -Database 'postgres' `
    -Sql "CREATE ROLE $($script:AppRole) NOLOGIN NOSUPERUSER NOCREATEDB NOCREATEROLE NOREPLICATION NOBYPASSRLS"
  $script:CreatedRoles.Add($script:AppRole)

  Invoke-Psql -Database 'postgres' `
    -Sql "CREATE ROLE $($script:MigratorRole) NOLOGIN NOSUPERUSER NOCREATEDB NOCREATEROLE NOREPLICATION NOBYPASSRLS"
  $script:CreatedRoles.Add($script:MigratorRole)

  Add-RecordedGrant -Database 'postgres' `
    -Sql "GRANT CONNECT ON DATABASE $($script:DevDatabase) TO $($script:AppRole)" `
    -Description "Granted development database CONNECT to $($script:AppRole)"

  Add-RecordedGrant -Database 'postgres' `
    -Sql "GRANT CONNECT ON DATABASE $($script:DevDatabase) TO $($script:MigratorRole)" `
    -Description "Granted development database CONNECT to $($script:MigratorRole)"

  $appPlain = Configure-RolePassword -Role $script:AppRole
  $migratorPlain = Configure-RolePassword -Role $script:MigratorRole

  Add-RecordedGrant -Database $script:DevDatabase `
    -Sql "GRANT USAGE ON SCHEMA public TO $($script:AppRole)" `
    -Description "Granted public-schema USAGE to $($script:AppRole)"

  Add-RecordedGrant -Database $script:DevDatabase `
    -Sql "GRANT SELECT, INSERT, UPDATE, DELETE ON ALL TABLES IN SCHEMA public TO $($script:AppRole)" `
    -Description "Granted CRUD on public tables to $($script:AppRole)"

  Add-RecordedGrant -Database $script:DevDatabase `
    -Sql "GRANT USAGE, SELECT, UPDATE ON ALL SEQUENCES IN SCHEMA public TO $($script:AppRole)" `
    -Description "Granted sequence use to $($script:AppRole)"

  Add-RecordedGrant -Database $script:DevDatabase `
    -Sql "GRANT USAGE, CREATE ON SCHEMA public TO $($script:MigratorRole)" `
    -Description "Granted public-schema USAGE and CREATE to $($script:MigratorRole)"

  Add-RecordedGrant -Database $script:DevDatabase `
    -Sql "ALTER DEFAULT PRIVILEGES FOR ROLE $($script:MigratorRole) IN SCHEMA public GRANT SELECT, INSERT, UPDATE, DELETE ON TABLES TO $($script:AppRole)" `
    -Description "Set future-table CRUD defaults for objects created by $($script:MigratorRole)"

  Add-RecordedGrant -Database $script:DevDatabase `
    -Sql "ALTER DEFAULT PRIVILEGES FOR ROLE $($script:MigratorRole) IN SCHEMA public GRANT USAGE, SELECT, UPDATE ON SEQUENCES TO $($script:AppRole)" `
    -Description "Set future-sequence defaults for objects created by $($script:MigratorRole)"

  Add-RecordedGrant -Database $script:DevDatabase `
    -Sql "ALTER DEFAULT PRIVILEGES FOR ROLE $($script:MigratorRole) IN SCHEMA public GRANT USAGE ON TYPES TO $($script:AppRole)" `
    -Description "Set future-type USAGE defaults for objects created by $($script:MigratorRole)"

  $previousMigrationPgPassword = [Environment]::GetEnvironmentVariable('PGPASSWORD', 'Process')
  try {
    [Environment]::SetEnvironmentVariable('PGPASSWORD', $migratorPlain, 'Process')

    $migrationIdentity = @(
      Invoke-PsqlAsRole -Database $script:DevDatabase -Role $script:MigratorRole `
        -Sql 'SELECT current_user || ''|'' || current_database()'
    )
    if ($migrationIdentity.Count -ne 1 -or $migrationIdentity[0] -ne "$($script:MigratorRole)|$($script:DevDatabase)") {
      throw 'Migration-role identity verification failed.'
    }
    $script:CompletedSteps.Add("Verified migration connection identity as $($script:MigratorRole)")
  } finally {
    [Environment]::SetEnvironmentVariable('PGPASSWORD', $previousMigrationPgPassword, 'Process')
    $previousMigrationPgPassword = $null
  }

  if (Test-Path -LiteralPath $script:EnvFile) {
    throw 'server/.env appeared during setup; it will not be overwritten.'
  }

  $encodedAppPassword = [Uri]::EscapeDataString($appPlain)
  $envContent = @(
    'NODE_ENV=development',
    'PORT=4000',
    'CORS_ORIGIN=http://localhost:5173',
    'USE_LOCAL_STORE=false',
    "DATABASE_URL=postgresql://$($script:AppRole):$encodedAppPassword@localhost:5432/$($script:DevDatabase)"
  ) -join "`n"

  $envBytes = [Text.UTF8Encoding]::new($false).GetBytes($envContent + "`n")
  $envStream = [IO.File]::Open(
    $script:EnvFile,
    [IO.FileMode]::CreateNew,
    [IO.FileAccess]::Write,
    [IO.FileShare]::None
  )
  $script:EnvCreatedByThisRun = $true
  $envStream.Write($envBytes, 0, $envBytes.Length)
  $envStream.Dispose()
  $envStream = $null
  $script:EnvWriteCompleted = $true
  $script:CompletedSteps.Add('Created server/.env with the app DATABASE_URL only')

  Write-Host "Future Prisma migration objects will be owned by $($script:MigratorRole) only when Prisma connects as that role."
  Write-Host 'The migrator password is not stored in server/.env or another file; supply it only when explicitly running an approved migration command.'
  Write-Host 'No migrations were run and no application source files were changed.'
} catch {
  $script:FailureMessage = $_.Exception.Message
} finally {
  if ($null -ne $envStream) {
    $envStream.Dispose()
  }

  if ($script:EnvCreatedByThisRun -and -not $script:EnvWriteCompleted -and (Test-Path -LiteralPath $script:EnvFile)) {
    try {
      Remove-Item -LiteralPath $script:EnvFile -Force
    } catch {
      $script:FailureMessage = "Could not remove the incomplete .env created by this run: $($_.Exception.Message)"
    }
  }

  [Environment]::SetEnvironmentVariable('PGPASSWORD', $oldPgPassword, 'Process')

  if ($null -ne $adminSecure) {
    $adminSecure.Dispose()
  }

  $adminPlain = $null
  $appPlain = $null
  $migratorPlain = $null
  $envContent = $null
  $oldPgPassword = $null

  Write-Host ''
  Write-Host 'Resources created by this run:'
  if ($script:CreatedDatabases.Count -eq 0) { Write-Host '  Databases: none' }
  else { Write-Host "  Databases: $($script:CreatedDatabases -join ', ')" }

  if ($script:CreatedRoles.Count -eq 0) { Write-Host '  Roles: none' }
  else { Write-Host "  Roles: $($script:CreatedRoles -join ', ')" }

  if ($script:EnvWriteCompleted) { Write-Host '  File: server/.env' }
  else { Write-Host '  File: none' }

  Write-Host 'Completed setup steps:'
  if ($script:CompletedSteps.Count -eq 0) { Write-Host '  None' }
  else {
    foreach ($step in $script:CompletedSteps) {
      Write-Host "  $step"
    }
  }

  if ($null -ne $script:FailureMessage) {
    Write-Host "Setup stopped: $($script:FailureMessage)"
  }
}

if ($null -ne $script:FailureMessage) {
  throw "Setup incomplete: $($script:FailureMessage)"
}
