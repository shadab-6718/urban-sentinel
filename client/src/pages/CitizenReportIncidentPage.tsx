import React, { useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Link } from 'react-router-dom';
import { AlertCircle, CheckCircle2, FilePlus2, MapPin, PhoneCall, Upload, X } from 'lucide-react';
import { api } from '../lib/api';
import { useAuth } from '../context/AuthContext';

interface EvidenceFile {
  fileName: string;
  fileType: string;
  sizeBytes: number;
  dataUrl: string;
}

export function CitizenReportIncidentPage() {
  const { user } = useAuth();
  const queryClient = useQueryClient();

  const [categoryId, setCategoryId] = useState('');
  const [title, setTitle] = useState('');
  const [description, setDescription] = useState('');
  const [incidentAt, setIncidentAt] = useState(() => {
    const d = new Date(Date.now() - 3600_000);
    return new Date(d.getTime() - d.getTimezoneOffset() * 60000).toISOString().slice(0, 16);
  });
  const [districtId, setDistrictId] = useState(user?.assignedDistrictId ?? '');
  const [locality, setLocality] = useState('');
  const [latitude, setLatitude] = useState('');
  const [longitude, setLongitude] = useState('');
  const [contactPhone, setContactPhone] = useState(user?.phone ?? '');
  const [contactEmail, setContactEmail] = useState(user?.email ?? '');
  const [evidenceFiles, setEvidenceFiles] = useState<EvidenceFile[]>([]);
  const [formError, setFormError] = useState<string | null>(null);
  const [submittedReport, setSubmittedReport] = useState<{ reportCode: string; title: string; status: string } | null>(null);

  const { data: options } = useQuery({
    queryKey: ['public-options'],
    queryFn: async () => (await api.get('/public/options')).data.data as {
      districts: Array<{ id: string; name: string; centerLat: number; centerLng: number }>;
      categories: Array<{ id: string; name: string }>;
    },
  });

  const submitMutation = useMutation({
    mutationFn: async () => {
      const parsedDate = new Date(incidentAt);
      if (Number.isNaN(parsedDate.getTime())) {
        throw new Error('Please enter a valid incident date and time.');
      }
      const isoDate = parsedDate.toISOString();
      const payload = {
        categoryId,
        title: title.trim(),
        description: description.trim(),
        incidentAt: isoDate,
        districtId: districtId || null,
        locality: locality.trim(),
        latitude: latitude.trim() ? Number(latitude) : null,
        longitude: longitude.trim() ? Number(longitude) : null,
        contactPhone: contactPhone.trim() || null,
        contactEmail: contactEmail.trim() || null,
        evidenceFiles,
      };
      return (await api.post('/citizen/reports', payload)).data.data;
    },
    onSuccess: (created) => {
      setSubmittedReport({
        reportCode: created.reportCode,
        title: created.title,
        status: created.status,
      });
      setTitle('');
      setDescription('');
      setLocality('');
      setLatitude('');
      setLongitude('');
      setEvidenceFiles([]);
      setFormError(null);
      queryClient.invalidateQueries({ queryKey: ['citizen-reports'] });
      queryClient.invalidateQueries({ queryKey: ['citizen-my-reports-summary'] });
    },
    onError: (err: unknown) => {
      const apiErr = (err as { response?: { data?: { error?: { message?: string } } } })?.response?.data?.error;
      setFormError(apiErr?.message || 'Could not submit incident report. Please check all required fields.');
    },
  });

  const handleFileUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    const files = Array.from(e.target.files ?? []);
    const allowed = new Set(['image/jpeg', 'image/png', 'image/webp', 'application/pdf']);
    for (const file of files) {
      if (evidenceFiles.length >= 3) break;
      if (!allowed.has(file.type)) {
        setFormError(`Unsupported file type "${file.name}". Allowed: JPG, PNG, WebP, PDF.`);
        continue;
      }
      if (file.size > 1_200_000) {
        setFormError(`File "${file.name}" exceeds 1.2 MB limit.`);
        continue;
      }
      const reader = new FileReader();
      reader.onload = () => {
        if (typeof reader.result === 'string') {
          setEvidenceFiles((prev) => [
            ...prev.slice(0, 2),
            {
              fileName: file.name,
              fileType: file.type,
              sizeBytes: file.size,
              dataUrl: reader.result as string,
            },
          ]);
        }
      };
      reader.readAsDataURL(file);
    }
    e.target.value = '';
  };

  const handleDistrictChange = (val: string) => {
    setDistrictId(val);
    const dist = (options?.districts ?? []).find((d) => d.id === val);
    if (dist && !latitude && !longitude) {
      setLatitude(String(dist.centerLat));
      setLongitude(String(dist.centerLng));
    }
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    setFormError(null);
    if (!categoryId) {
      setFormError('Please select an incident category.');
      return;
    }
    const parsedDate = new Date(incidentAt);
    if (!incidentAt || Number.isNaN(parsedDate.getTime())) {
      setFormError('Please enter a valid incident date and time.');
      return;
    }
    if (latitude.trim() && (Number(latitude) < 15.5 || Number(latitude) > 20.5)) {
      setFormError('Latitude must be within Telangana bounds (15.5 to 20.5).');
      return;
    }
    if (longitude.trim() && (Number(longitude) < 77.0 || Number(longitude) > 81.5)) {
      setFormError('Longitude must be within Telangana bounds (77.0 to 81.5).');
      return;
    }
    submitMutation.mutate();
  };

  return (
    <div className="max-w-3xl mx-auto flex flex-col gap-5">
      <div>
        <h1 className="font-headline text-headline-lg flex items-center gap-2">
          <FilePlus2 className="w-6 h-6 text-light-primary" />
          <span>Report a Public Safety Incident</span>
        </h1>
        <p className="font-body text-body-md text-light-muted dark:text-dark-muted mt-0.5">
          Submit a structured report to Urban Sentinel reviewers. All citizen submissions enter an officer verification workflow and do not automatically alter official crime statistics.
        </p>
      </div>

      {/* Emergency Warning */}
      <div className="rounded bg-high/10 border border-high/30 p-3.5 flex items-start gap-2.5 text-body-sm">
        <PhoneCall className="w-4 h-4 text-high-text shrink-0 mt-0.5" />
        <span>
          <strong>Active Emergency?</strong> If a crime is in progress or someone is in immediate danger, dial <strong>112</strong> or <strong>100</strong> immediately before completing this form.
        </span>
      </div>

      {submittedReport && (
        <div role="status" className="rounded bg-verified/15 border border-verified/30 p-4 flex flex-col gap-2">
          <div className="flex items-center gap-2 font-headline text-headline-sm text-verified-text">
            <CheckCircle2 className="w-5 h-5" />
            <span>Incident Report Submitted ({submittedReport.reportCode})</span>
          </div>
          <p className="font-body text-body-md">
            Your report "<strong>{submittedReport.title}</strong>" has been saved with status <strong>{submittedReport.status}</strong>. An authorized administrator will review it.
          </p>
          <div className="flex gap-3 pt-1">
            <Link to="/citizen/reports" className="font-label text-label-md text-light-primary underline">
              Track in My Reports →
            </Link>
            <button
              type="button"
              onClick={() => setSubmittedReport(null)}
              className="font-label text-label-md text-light-muted hover:underline"
            >
              Submit Another Report
            </button>
          </div>
        </div>
      )}

      {formError && (
        <div role="alert" className="rounded bg-critical/15 border border-critical/30 p-3 text-critical-text flex items-center gap-2 text-body-sm">
          <AlertCircle className="w-4 h-4 shrink-0" />
          <span>{formError}</span>
        </div>
      )}

      <form
        onSubmit={handleSubmit}
        className="rounded-lg bg-light-surface dark:bg-dark-surface border border-light-border dark:border-dark-border p-6 flex flex-col gap-4"
      >
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          <div>
            <label htmlFor="report-category" className="block font-label text-label-md mb-1">
              Incident Category *
            </label>
            <select
              id="report-category"
              required
              value={categoryId}
              onChange={(e) => setCategoryId(e.target.value)}
              className="w-full h-10 px-3 rounded bg-light-surface-secondary dark:bg-dark-surface-secondary border border-light-border dark:border-dark-border text-body-md"
            >
              <option value="">Select Category</option>
              {(options?.categories ?? []).map((c) => (
                <option key={c.id} value={c.id}>
                  {c.name}
                </option>
              ))}
            </select>
          </div>

          <div>
            <label htmlFor="report-datetime" className="block font-label text-label-md mb-1">
              Date &amp; Time of Incident *
            </label>
            <input
              id="report-datetime"
              type="datetime-local"
              required
              value={incidentAt}
              onChange={(e) => setIncidentAt(e.target.value)}
              className="w-full h-10 px-3 rounded bg-light-surface-secondary dark:bg-dark-surface-secondary border border-light-border dark:border-dark-border text-body-md"
            />
          </div>
        </div>

        <div>
          <label htmlFor="report-title" className="block font-label text-label-md mb-1">
            Incident Summary / Title *
          </label>
          <input
            id="report-title"
            type="text"
            required
            minLength={4}
            maxLength={200}
            value={title}
            onChange={(e) => setTitle(e.target.value)}
            placeholder="Brief factual summary (e.g., Two-wheeler theft near Madhapur metro gate)"
            className="w-full h-10 px-3 rounded bg-light-surface-secondary dark:bg-dark-surface-secondary border border-light-border dark:border-dark-border text-body-md"
          />
        </div>

        <div>
          <label htmlFor="report-description" className="block font-label text-label-md mb-1">
            Detailed Description *
          </label>
          <textarea
            id="report-description"
            required
            minLength={10}
            maxLength={2000}
            rows={4}
            value={description}
            onChange={(e) => setDescription(e.target.value)}
            placeholder="Describe what happened, observable details, direction/vehicle info if relevant. Do not include sensitive passwords or financial PINs."
            className="w-full p-3 rounded bg-light-surface-secondary dark:bg-dark-surface-secondary border border-light-border dark:border-dark-border text-body-md"
          />
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          <div>
            <label htmlFor="report-district" className="block font-label text-label-md mb-1">
              Telangana District *
            </label>
            <select
              id="report-district"
              required
              value={districtId}
              onChange={(e) => handleDistrictChange(e.target.value)}
              className="w-full h-10 px-3 rounded bg-light-surface-secondary dark:bg-dark-surface-secondary border border-light-border dark:border-dark-border text-body-md"
            >
              <option value="">Select District</option>
              {(options?.districts ?? []).map((d) => (
                <option key={d.id} value={d.id}>
                  {d.name}
                </option>
              ))}
            </select>
          </div>

          <div>
            <label htmlFor="report-locality" className="block font-label text-label-md mb-1">
              Locality / Landmark *
            </label>
            <input
              id="report-locality"
              type="text"
              required
              minLength={2}
              maxLength={160}
              value={locality}
              onChange={(e) => setLocality(e.target.value)}
              placeholder="e.g., Banjara Hills Road No. 12"
              className="w-full h-10 px-3 rounded bg-light-surface-secondary dark:bg-dark-surface-secondary border border-light-border dark:border-dark-border text-body-md"
            />
          </div>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          <div>
            <label htmlFor="report-lat" className="block font-label text-label-md mb-1">
              Latitude (Optional, Telangana 15.5–20.5)
            </label>
            <div className="relative">
              <MapPin className="w-4 h-4 absolute left-3 top-3 text-light-muted dark:text-dark-muted" />
              <input
                id="report-lat"
                type="number"
                step="0.0001"
                min={15.5}
                max={20.5}
                value={latitude}
                onChange={(e) => setLatitude(e.target.value)}
                placeholder="e.g., 17.4483"
                className="w-full h-10 pl-9 pr-3 rounded bg-light-surface-secondary dark:bg-dark-surface-secondary border border-light-border dark:border-dark-border text-body-md"
              />
            </div>
          </div>

          <div>
            <label htmlFor="report-lng" className="block font-label text-label-md mb-1">
              Longitude (Optional, Telangana 77.0–81.5)
            </label>
            <input
              id="report-lng"
              type="number"
              step="0.0001"
              min={77.0}
              max={81.5}
              value={longitude}
              onChange={(e) => setLongitude(e.target.value)}
              placeholder="e.g., 78.3915"
              className="w-full h-10 px-3 rounded bg-light-surface-secondary dark:bg-dark-surface-secondary border border-light-border dark:border-dark-border text-body-md"
            />
          </div>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          <div>
            <label htmlFor="report-phone" className="block font-label text-label-md mb-1">
              Contact Phone (Optional)
            </label>
            <input
              id="report-phone"
              type="tel"
              value={contactPhone}
              onChange={(e) => setContactPhone(e.target.value)}
              placeholder="+91-9848012345"
              className="w-full h-10 px-3 rounded bg-light-surface-secondary dark:bg-dark-surface-secondary border border-light-border dark:border-dark-border text-body-md"
            />
          </div>

          <div>
            <label htmlFor="report-email" className="block font-label text-label-md mb-1">
              Contact Email (Optional)
            </label>
            <input
              id="report-email"
              type="email"
              value={contactEmail}
              onChange={(e) => setContactEmail(e.target.value)}
              className="w-full h-10 px-3 rounded bg-light-surface-secondary dark:bg-dark-surface-secondary border border-light-border dark:border-dark-border text-body-md"
            />
          </div>
        </div>

        {/* Supporting Evidence Upload */}
        <div>
          <label className="block font-label text-label-md mb-1">
            Supporting Evidence (Optional · max 3 files · JPG/PNG/WebP/PDF · ≤1.2MB each)
          </label>
          <label className="inline-flex items-center gap-2 px-3 py-2 rounded border border-dashed border-light-border dark:border-dark-border bg-light-surface-secondary dark:bg-dark-surface-secondary cursor-pointer font-label text-label-md hover:border-light-primary">
            <Upload className="w-4 h-4" />
            <span>Attach Supporting File</span>
            <input
              type="file"
              accept="image/jpeg,image/png,image/webp,application/pdf"
              multiple
              onChange={handleFileUpload}
              className="hidden"
            />
          </label>
          {evidenceFiles.length > 0 && (
            <div className="mt-2 flex flex-wrap gap-2">
              {evidenceFiles.map((file, idx) => (
                <div key={`${file.fileName}-${idx}`} className="inline-flex items-center gap-2 px-2.5 py-1 rounded bg-light-surface-secondary dark:bg-dark-surface-secondary border border-light-border dark:border-dark-border font-mono text-mono-sm">
                  <span>{file.fileName}</span>
                  <button
                    type="button"
                    aria-label={`Remove ${file.fileName}`}
                    onClick={() => setEvidenceFiles((prev) => prev.filter((_, i) => i !== idx))}
                  >
                    <X className="w-3.5 h-3.5" />
                  </button>
                </div>
              ))}
            </div>
          )}
        </div>

        <div className="pt-2 flex items-center justify-end gap-3 border-t border-light-border dark:border-dark-border">
          <button
            type="submit"
            disabled={submitMutation.isPending}
            className="px-5 py-2.5 rounded bg-light-primary text-white font-label text-label-lg hover:opacity-90 disabled:opacity-50"
          >
            {submitMutation.isPending ? 'Submitting Report...' : 'Submit Report for Review'}
          </button>
        </div>
      </form>
    </div>
  );
}
