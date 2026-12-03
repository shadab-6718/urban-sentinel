import { useQuery } from '@tanstack/react-query';
import { ExternalLink, LifeBuoy, PhoneCall, ShieldCheck } from 'lucide-react';
import { api } from '../lib/api';

interface SafetyResourcesPayload {
  emergencyHelplines: Array<{
    name: string;
    number: string;
    description: string;
    category: string;
    url?: string;
    verifiedSource: string;
  }>;
  officialPortals: Array<{
    name: string;
    url: string;
    description: string;
  }>;
  safetyGuidelines: Array<{
    title: string;
    points: string[];
  }>;
}

export function CitizenSafetyResourcesPage() {
  const { data, isLoading } = useQuery({
    queryKey: ['public-safety-resources'],
    queryFn: async () => (await api.get('/public/safety-resources')).data.data as SafetyResourcesPayload,
  });

  if (isLoading || !data) {
    return <div className="p-8 text-center text-light-muted dark:text-dark-muted">Loading verified safety resources...</div>;
  }

  return (
    <div className="flex flex-col gap-6">
      <div>
        <h1 className="font-headline text-headline-lg flex items-center gap-2">
          <LifeBuoy className="w-6 h-6 text-light-primary" />
          <span>Emergency Helplines &amp; Citizen Safety Resources</span>
        </h1>
        <p className="font-body text-body-md text-light-muted dark:text-dark-muted mt-0.5">
          Verified Indian &amp; Telangana official emergency contact numbers, cybercrime reporting links, and public safety guidance.
        </p>
      </div>

      {/* Emergency Helplines */}
      <section className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
        {data.emergencyHelplines.map((item) => (
          <div
            key={item.number}
            className="rounded-lg bg-light-surface dark:bg-dark-surface border border-light-border dark:border-dark-border p-5 flex flex-col gap-2"
          >
            <div className="flex items-center justify-between">
              <span className="px-2 py-0.5 rounded-sm bg-light-primary/10 text-light-primary dark:text-info-text font-mono text-mono-sm">
                {item.category}
              </span>
              <PhoneCall className="w-4 h-4 text-light-primary" />
            </div>
            <div className="font-data text-3xl font-semibold text-light-primary dark:text-info-text">{item.number}</div>
            <div className="font-headline text-headline-sm">{item.name}</div>
            <p className="font-body text-body-sm text-light-muted dark:text-dark-muted">{item.description}</p>
            <div className="mt-auto pt-2 font-mono text-mono-sm text-light-muted dark:text-dark-muted">
              Verified: {item.verifiedSource}
            </div>
          </div>
        ))}
      </section>

      {/* Official Portals */}
      <section className="rounded-lg bg-light-surface dark:bg-dark-surface border border-light-border dark:border-dark-border p-6 flex flex-col gap-4">
        <h2 className="font-headline text-headline-md">Official Police &amp; Cybercrime Portals</h2>
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          {data.officialPortals.map((p) => (
            <a
              key={p.url}
              href={p.url}
              target="_blank"
              rel="noreferrer"
              className="p-4 rounded bg-light-surface-secondary dark:bg-dark-surface-secondary border border-light-border dark:border-dark-border hover:border-light-primary flex flex-col gap-1"
            >
              <div className="font-headline text-headline-sm text-light-primary dark:text-info-text inline-flex items-center gap-1.5">
                <span>{p.name}</span>
                <ExternalLink className="w-4 h-4" />
              </div>
              <div className="font-mono text-mono-sm text-light-muted dark:text-dark-muted">{p.url}</div>
              <p className="font-body text-body-sm mt-1">{p.description}</p>
            </a>
          ))}
        </div>
      </section>

      {/* Safety Tips */}
      <section className="grid grid-cols-1 md:grid-cols-3 gap-4">
        {data.safetyGuidelines.map((guide) => (
          <div
            key={guide.title}
            className="rounded-lg bg-light-surface dark:bg-dark-surface border border-light-border dark:border-dark-border p-5 flex flex-col gap-3"
          >
            <div className="flex items-center gap-2 font-headline text-headline-sm">
              <ShieldCheck className="w-5 h-5 text-verified-text shrink-0" />
              <span>{guide.title}</span>
            </div>
            <ul className="list-disc pl-5 space-y-2 font-body text-body-sm text-light-muted dark:text-dark-muted">
              {guide.points.map((pt, idx) => (
                <li key={idx}>{pt}</li>
              ))}
            </ul>
          </div>
        ))}
      </section>
    </div>
  );
}
