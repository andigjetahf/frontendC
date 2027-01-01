'use client';

import React, { useEffect, useState } from 'react';
import Link from 'next/link';
import { useParams } from 'next/navigation';
import { apiRequest } from '@/lib/api-client';
import {
  CERTIFICATION_DECISION_LABEL,
  CERTIFICATION_FORM_LABEL,
  CHAPTER_STATUS_LABEL,
  COMMISSION_ROLE_LABEL,
  formatDateTime,
  GATE_STATUS_LABEL,
  PROFESSIONAL_FIELD_LABEL,
  PROJECT_ORIGIN_LABEL,
  PROJECT_PHASE_LABEL,
  PROJECT_TEAM_ROLE_LABEL,
  PROJECT_TIER_LABEL,
  SUBMISSION_STATUS_LABEL,
} from '@/lib/format';
import type { OfficialDossierResponse } from '@/lib/types';

/**
 * Pamja zyrtare Print / PDF e Dosjes se Projektit ("Harry Fultz"):
 * Ngarkon GET /api/v1/projects/:projectId/official-dossier dhe fsheh
 * menute/butonat gjate printimit permes klasave print:* te Tailwind.
 */
export default function ProjectOfficialDossierPage() {
  const { projectId } = useParams<{ projectId: string }>();
  const [dossier, setDossier] = useState<OfficialDossierResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!projectId) return;
    let cancelled = false;
    setLoading(true);
    apiRequest<OfficialDossierResponse>(`/projects/${projectId}/official-dossier`)
      .then((res) => {
        if (!cancelled) setDossier(res);
      })
      .catch((err) => {
        if (!cancelled) {
          setError(err instanceof Error ? err.message : 'Nuk u ngarkua Dosja Zyrtare.');
        }
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, [projectId]);

  if (loading) {
    return <div className="p-8 text-sm text-slate-600">Duke përgatitur Dosjen Zyrtare...</div>;
  }
  if (error || !dossier) {
    return (
      <div className="rounded-xl border border-red-200 bg-red-50 p-6 text-sm text-red-800">
        {error ?? 'Dosja nuk u gjet.'}{' '}
        <Link href={`/projects/${projectId}`} className="underline">
          Kthehu te projekti
        </Link>
      </div>
    );
  }

  const p = dossier.project;

  return (
    <article className="mx-auto max-w-4xl space-y-6 rounded-xl border border-slate-200 bg-white p-8 text-slate-900 shadow-sm print:max-w-none print:rounded-none print:border-0 print:p-4 print:shadow-none">
      {/* Shiriti i veprimeve (fshehur gjate printimit PDF) */}
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-200 pb-4 print:hidden">
        <Link
          href={`/projects/${p.id}`}
          className="rounded-lg border border-slate-300 px-3 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50"
        >
          ← Kthehu te projekti
        </Link>
        <button
          type="button"
          onClick={() => window.print()}
          className="rounded-lg bg-slate-900 px-4 py-2 text-xs font-semibold text-white hover:bg-slate-800"
        >
          Printo / Ruaj si PDF
        </button>
      </div>

      {/* Koka zyrtare e dokumentit */}
      <header className="border-b-2 border-slate-900 pb-4 text-center">
        <div className="text-xs font-semibold uppercase tracking-widest text-slate-600">
          Instituti &ldquo;Harry Fultz&rdquo; · Platforma e Klubeve &amp; Projekteve
        </div>
        <h1 className="mt-1 text-2xl font-bold uppercase tracking-tight">
          Dosja Zyrtare e Projektit
        </h1>
        <p className="mt-1 text-sm font-medium text-slate-700">{p.title}</p>
        <div className="mt-2 text-xs text-slate-500">
          Gjeneruar më: {formatDateTime(dossier.generated_at)} · Viti shkollor: {p.academic_year_code}
        </div>
      </header>

      {/* 1. Të dhënat kryesore & ekipi */}
      <section className="break-inside-avoid space-y-3">
        <h2 className="border-b border-slate-300 pb-1 text-sm font-bold uppercase text-slate-800">
          1. Të dhënat e Përgjithshme &amp; Ekipi
        </h2>
        <dl className="grid grid-cols-2 gap-x-6 gap-y-2 text-xs sm:grid-cols-3">
          <div><dt className="text-slate-500">Klubi</dt><dd className="font-semibold">{p.club_name}</dd></div>
          <div><dt className="text-slate-500">Drejtimi profesional</dt><dd className="font-semibold">{PROFESSIONAL_FIELD_LABEL[p.professional_field]}</dd></div>
          <div><dt className="text-slate-500">Niveli</dt><dd className="font-semibold">{PROJECT_TIER_LABEL[p.project_tier]}</dd></div>
          <div><dt className="text-slate-500">Origjina</dt><dd className="font-semibold">{PROJECT_ORIGIN_LABEL[p.origin_type]}</dd></div>
          <div><dt className="text-slate-500">Faza aktuale</dt><dd className="font-semibold">Faza {p.current_phase} — {PROJECT_PHASE_LABEL[p.current_phase] ?? ''}</dd></div>
          <div><dt className="text-slate-500">Statusi</dt><dd className="font-semibold">{SUBMISSION_STATUS_LABEL[p.current_status]}</dd></div>
        </dl>
        {p.description && <p className="text-xs leading-relaxed text-slate-700">{p.description}</p>}
        <table className="w-full border border-slate-300 text-left text-xs">
          <thead className="bg-slate-100">
            <tr>
              <th className="border-b border-slate-300 px-2.5 py-1.5">Emër Mbiemër</th>
              <th className="border-b border-slate-300 px-2.5 py-1.5">Përdoruesi</th>
              <th className="border-b border-slate-300 px-2.5 py-1.5">Roli në projekt</th>
            </tr>
          </thead>
          <tbody>
            {p.team.map((m) => (
              <tr key={m.user_id} className="border-b border-slate-200">
                <td className="px-2.5 py-1.5">{m.user?.full_name ?? m.user_id}</td>
                <td className="px-2.5 py-1.5">{m.user?.username ?? '—'}</td>
                <td className="px-2.5 py-1.5">{PROJECT_TEAM_ROLE_LABEL[m.team_role]}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </section>

      {dossier.manual_applicable && (
        <>
          {/* 2. Portat sekuenciale G1–G6 */}
          <section className="break-inside-avoid space-y-2">
            <h2 className="border-b border-slate-300 pb-1 text-sm font-bold uppercase text-slate-800">
              2. Portat e Kontrollit (G1–G6)
            </h2>
            <table className="w-full border border-slate-300 text-left text-xs">
              <thead className="bg-slate-100">
                <tr>
                  <th className="border-b border-slate-300 px-2.5 py-1.5">Porta</th>
                  <th className="border-b border-slate-300 px-2.5 py-1.5">Statusi</th>
                  <th className="border-b border-slate-300 px-2.5 py-1.5">Shqyrtuesi / Data</th>
                  <th className="border-b border-slate-300 px-2.5 py-1.5">Koment</th>
                </tr>
              </thead>
              <tbody>
                {dossier.gates.map((g) => (
                  <tr key={g.id} className="border-b border-slate-200">
                    <td className="px-2.5 py-1.5 font-medium">{g.title}</td>
                    <td className="px-2.5 py-1.5">{GATE_STATUS_LABEL[g.status]}</td>
                    <td className="px-2.5 py-1.5">
                      {g.reviewer?.full_name ?? '—'} {g.reviewed_at ? `(${formatDateTime(g.reviewed_at)})` : ''}
                    </td>
                    <td className="px-2.5 py-1.5">{g.review_note || '—'}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </section>

          {/* 3. Formularët e certifikimit Alfa – Beta – Release */}
          <section className="break-inside-avoid space-y-2">
            <h2 className="border-b border-slate-300 pb-1 text-sm font-bold uppercase text-slate-800">
              3. Formularët e Certifikimit (Alfa – Beta – Release)
            </h2>
            {dossier.certifications.length === 0 ? (
              <p className="text-xs text-slate-500">Nuk ka ende formularë certifikimi të nënshkruar.</p>
            ) : (
              <div className="space-y-2">
                {dossier.certifications.map((c) => (
                  <div key={c.id} className="rounded border border-slate-300 p-3 text-xs">
                    <div className="flex flex-wrap justify-between gap-2 font-semibold">
                      <span>{CERTIFICATION_FORM_LABEL[c.form_type]}</span>
                      <span>{CERTIFICATION_DECISION_LABEL[c.decision]}</span>
                    </div>
                    {c.technical_risk && <p className="mt-1"><strong>Risku teknik:</strong> {c.technical_risk}</p>}
                    {c.stability_status && <p className="mt-1"><strong>Stabiliteti:</strong> {c.stability_status}</p>}
                    {c.measurable_performance && <p className="mt-1"><strong>Performanca:</strong> {c.measurable_performance}</p>}
                    {c.smart_fulfillment && <p className="mt-1"><strong>Përputhja SMART:</strong> {c.smart_fulfillment}</p>}
                    {c.mentor_comments && <p className="mt-1"><strong>Komente:</strong> {c.mentor_comments}</p>}
                    <div className="mt-1 text-[11px] text-slate-500">
                      Nënshkruar nga {c.signer?.full_name ?? '—'} · {formatDateTime(c.signed_at)}
                    </div>
                  </div>
                ))}
              </div>
            )}
          </section>

          {/* 4. Kapitujt Individualë 3+n & Deklarata e Autorësisë */}
          <section className="space-y-2">
            <h2 className="border-b border-slate-300 pb-1 text-sm font-bold uppercase text-slate-800">
              4. Kapitujt Individualë (3+n) &amp; Deklarata e Autorësisë
            </h2>
            {dossier.chapters.length === 0 ? (
              <p className="text-xs text-slate-500">Nuk ka kapituj individualë të dorëzuar.</p>
            ) : (
              dossier.chapters.map((ch) => (
                <div key={ch.user_id} className="break-inside-avoid space-y-1 rounded border border-slate-300 p-3 text-xs">
                  <div className="flex justify-between font-semibold">
                    <span>{ch.student?.full_name ?? ch.user_id}</span>
                    <span>{CHAPTER_STATUS_LABEL[ch.status]}</span>
                  </div>
                  <p><strong>Roli &amp; përgjegjësitë:</strong> {ch.role_and_responsibilities || '—'}</p>
                  <p><strong>Objektivat:</strong> {ch.personal_objectives || '—'}</p>
                  <p><strong>Implementimi praktik:</strong> {ch.practical_implementation || '—'}</p>
                  <p><strong>Problemet &amp; zgjidhjet:</strong> {ch.problems_and_solutions || '—'}</p>
                  <p><strong>Kontributet e matshme:</strong> {ch.measurable_contributions || '—'}</p>
                  <p><strong>Referencat APA:</strong> {ch.apa_references || '—'}</p>
                  <p className="text-[11px] text-slate-600">
                    Deklarata e Autorësisë:{' '}
                    <strong>{ch.authorship_declaration_accepted ? 'E pranuar' : 'E papranuar'}</strong>
                    {ch.authorship_accepted_at ? ` (${formatDateTime(ch.authorship_accepted_at)})` : ''}
                  </p>
                </div>
              ))
            )}
          </section>

          {/* 5. Regjistri Javor "Di – Bën – Reklamon" */}
          <section className="break-inside-avoid space-y-2">
            <h2 className="border-b border-slate-300 pb-1 text-sm font-bold uppercase text-slate-800">
              5. Regjistri Javor &ldquo;Di – Bën – Reklamon&rdquo;
            </h2>
            {dossier.weekly_logs.length === 0 ? (
              <p className="text-xs text-slate-500">Nuk ka shënime javore të regjistruara.</p>
            ) : (
              <table className="w-full border border-slate-300 text-left text-xs">
                <thead className="bg-slate-100">
                  <tr>
                    <th className="border-b border-slate-300 px-2 py-1">Java / Nxënësi</th>
                    <th className="border-b border-slate-300 px-2 py-1">Di</th>
                    <th className="border-b border-slate-300 px-2 py-1">Bën</th>
                    <th className="border-b border-slate-300 px-2 py-1">Reklamon</th>
                  </tr>
                </thead>
                <tbody>
                  {dossier.weekly_logs.map((l) => (
                    <tr key={l.id} className="border-b border-slate-200">
                      <td className="px-2 py-1 align-top">
                        <strong>#{l.week_number}</strong> {l.student?.full_name ?? ''}
                      </td>
                      <td className="px-2 py-1 align-top">{l.di_theory}</td>
                      <td className="px-2 py-1 align-top">{l.ben_practice}</td>
                      <td className="px-2 py-1 align-top">{l.reklamon_demo}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            )}
          </section>

          {/* 6. Procesverbali i Komisionit Vlerësues */}
          <section className="break-inside-avoid space-y-3">
            <h2 className="border-b border-slate-300 pb-1 text-sm font-bold uppercase text-slate-800">
              6. Procesverbali i Komisionit Vlerësues
            </h2>
            <p className="text-xs">
              Statusi:{' '}
              <strong>
                {dossier.commission.finalized
                  ? `I mbyllur më ${formatDateTime(dossier.commission.finalized_at)} — Nota e Projektit: ${dossier.commission.final_project_grade} (${dossier.commission.final_project_score}/100)`
                  : 'Ende i pa mbyllur'}
              </strong>
            </p>
            {dossier.commission.final_note && (
              <p className="text-xs"><strong>Shënim përmbyllës:</strong> {dossier.commission.final_note}</p>
            )}
            <table className="w-full border border-slate-300 text-left text-xs">
              <thead className="bg-slate-100">
                <tr>
                  <th className="border-b border-slate-300 px-2.5 py-1.5">Objekti</th>
                  <th className="border-b border-slate-300 px-2.5 py-1.5">Pikë (0–100)</th>
                  <th className="border-b border-slate-300 px-2.5 py-1.5">Nota (4–10)</th>
                </tr>
              </thead>
              <tbody>
                <tr className="border-b border-slate-200 font-semibold">
                  <td className="px-2.5 py-1.5">Projekti (Komponenti A)</td>
                  <td className="px-2.5 py-1.5">{dossier.commission.project_average?.total_score ?? '—'}</td>
                  <td className="px-2.5 py-1.5">{dossier.commission.project_average?.grade ?? '—'}</td>
                </tr>
                {p.team
                  .filter((m) => m.team_role !== 'mentor')
                  .map((st) => {
                    const avg = dossier.commission.individual_averages[st.user_id];
                    return (
                      <tr key={st.user_id} className="border-b border-slate-200">
                        <td className="px-2.5 py-1.5">{st.user?.full_name ?? st.user_id} (Komp. B)</td>
                        <td className="px-2.5 py-1.5">{avg?.total_score ?? '—'}</td>
                        <td className="px-2.5 py-1.5 font-semibold">{avg?.grade ?? '—'}</td>
                      </tr>
                    );
                  })}
              </tbody>
            </table>

            {/* Vija e nënshkrimeve të anëtarëve të Komisionit */}
            <div className="grid grid-cols-2 gap-6 pt-6 sm:grid-cols-3">
              {dossier.commission.members.map((m) => (
                <div key={m.user_id} className="text-center text-xs">
                  <div className="border-b border-slate-800 pb-8" />
                  <div className="mt-1 font-semibold">{m.user?.full_name ?? m.user_id}</div>
                  <div className="text-[11px] text-slate-600">{COMMISSION_ROLE_LABEL[m.commission_role]}</div>
                </div>
              ))}
            </div>
          </section>
        </>
      )}
    </article>
  );
}
