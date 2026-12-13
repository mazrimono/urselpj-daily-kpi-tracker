import React, { useState } from 'react';
import { Download, MessageSquareText, FileSpreadsheet, Check, Eye, X } from 'lucide-react';
import {
  downloadOfficialReportCardPng,
  renderOfficialReportCardDataUrl,
  exportAllOutletsCsv,
  type ReportCardOptions,
} from '../lib/exporters';
import type { OutletDayRecord } from '../types/kpi';

interface ExportToolbarProps {
  reportCardOptions: ReportCardOptions;
  fileSlug: string;
  whatsAppText: string;
  dateKey: string;
  allRecordsByOutlet: Record<string, OutletDayRecord>;
  compact?: boolean;
}

export const ExportToolbar: React.FC<ExportToolbarProps> = ({
  reportCardOptions,
  fileSlug,
  whatsAppText,
  dateKey,
  allRecordsByOutlet,
  compact = false,
}) => {
  const [copied, setCopied] = useState(false);
  const [previewUrl, setPreviewUrl] = useState<string | null>(null);

  const handleCopyWhatsApp = async () => {
    try {
      await navigator.clipboard.writeText(whatsAppText);
      setCopied(true);
      setTimeout(() => setCopied(false), 2200);
    } catch {
      // Fallback textarea copy
      const ta = document.createElement('textarea');
      ta.value = whatsAppText;
      document.body.appendChild(ta);
      ta.select();
      document.execCommand('copy');
      document.body.removeChild(ta);
      setCopied(true);
      setTimeout(() => setCopied(false), 2200);
    }
  };

  const handlePreview = () => {
    const url = renderOfficialReportCardDataUrl(reportCardOptions);
    setPreviewUrl(url);
  };

  return (
    <>
      <div
        className={`bg-white rounded-2xl border border-slate-200/90 shadow-xs ${
          compact ? 'p-3' : 'p-4'
        }`}
      >
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div>
            <p className="text-xs font-extrabold uppercase tracking-wider text-[#0B1F3A]">
              One-Click EOD Declaration Exports
            </p>
            <p className="text-[11px] text-slate-500">
              Official PNG report card, WhatsApp summary, and 9-outlet CSV
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            {/* Preview Official Report Card */}
            <button
              type="button"
              onClick={handlePreview}
              title="Preview Official Report Card"
              className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl text-xs font-bold bg-slate-100 hover:bg-slate-200 text-slate-700 transition-colors cursor-pointer"
            >
              <Eye className="w-3.5 h-3.5" />
              Preview
            </button>

            {/* Download Official Report Card PNG */}
            <button
              type="button"
              id={`btn-download-png-${fileSlug}`}
              onClick={() => downloadOfficialReportCardPng(reportCardOptions, fileSlug)}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl text-xs font-bold bg-[#0052CC] hover:bg-[#003D99] text-white shadow-xs transition-colors cursor-pointer"
            >
              <Download className="w-3.5 h-3.5" />
              Official Report Card (PNG)
            </button>

            {/* Copy WhatsApp Report */}
            <button
              type="button"
              id={`btn-copy-wa-${fileSlug}`}
              onClick={handleCopyWhatsApp}
              className={`inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl text-xs font-bold transition-colors cursor-pointer shadow-xs ${
                copied
                  ? 'bg-emerald-600 text-white'
                  : 'bg-[#16A34A] hover:bg-[#15803D] text-white'
              }`}
            >
              {copied ? (
                <>
                  <Check className="w-3.5 h-3.5" />
                  Copied for WhatsApp!
                </>
              ) : (
                <>
                  <MessageSquareText className="w-3.5 h-3.5" />
                  Copy WhatsApp Report
                </>
              )}
            </button>

            {/* Export CSV / Excel */}
            <button
              type="button"
              id={`btn-export-csv-${fileSlug}`}
              onClick={() => exportAllOutletsCsv(dateKey, allRecordsByOutlet)}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl text-xs font-bold bg-[#FF6B00] hover:bg-[#E05A00] text-white shadow-xs transition-colors cursor-pointer"
            >
              <FileSpreadsheet className="w-3.5 h-3.5" />
              Export CSV / Excel
            </button>
          </div>
        </div>
      </div>

      {/* High-Res PNG Preview Modal */}
      {previewUrl && (
        <div
          className="fixed inset-0 z-50 bg-slate-900/75 backdrop-blur-xs flex items-center justify-center p-4"
          onClick={() => setPreviewUrl(null)}
        >
          <div
            className="bg-white rounded-2xl shadow-2xl max-w-3xl w-full overflow-hidden animate-pop-in"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="bg-[#0B1F3A] text-white px-5 py-3.5 flex items-center justify-between">
              <span className="text-sm font-bold">Official EOD Report Card Preview</span>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => downloadOfficialReportCardPng(reportCardOptions, fileSlug)}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-bold bg-[#FF6B00] hover:bg-[#E05A00] text-white cursor-pointer"
                >
                  <Download className="w-3.5 h-3.5" />
                  Download PNG
                </button>
                <button
                  type="button"
                  onClick={() => setPreviewUrl(null)}
                  className="p-1.5 rounded-lg hover:bg-white/10 text-slate-300 hover:text-white cursor-pointer"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>
            </div>
            <div className="p-4 bg-slate-100 max-h-[80vh] overflow-auto flex justify-center">
              <img
                src={previewUrl}
                alt="Official URSELPJ KPI Report Card"
                className="max-w-full h-auto rounded-md shadow-md border border-slate-300"
              />
            </div>
          </div>
        </div>
      )}
    </>
  );
};
