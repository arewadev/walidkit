import React, { useEffect, useState } from 'react';
import JSZip from 'jszip';
import { Check, Copy, Download, FileCode2, X } from 'lucide-react';
import { triggerDownload } from '../utils/exporters';

interface AndroidFile {
  path: string;
  content: string;
}

interface AndroidSourceModalProps {
  onClose: () => void;
}

export const AndroidSourceModal: React.FC<AndroidSourceModalProps> = ({ onClose }) => {
  const [files, setFiles] = useState<AndroidFile[]>([]);
  const [selectedPath, setSelectedPath] = useState<string>('');
  const [loading, setLoading] = useState(true);
  const [copied, setCopied] = useState(false);

  useEffect(() => {
    fetch('/api/android-source')
      .then((r) => r.json())
      .then((data) => {
        const list: AndroidFile[] = data.files ?? [];
        setFiles(list);
        if (list.length > 0) setSelectedPath(list[0].path);
      })
      .finally(() => setLoading(false));
  }, []);

  const activeFile = files.find((f) => f.path === selectedPath) ?? files[0];

  const handleDownloadZip = async () => {
    const zip = new JSZip();
    for (const f of files) {
      zip.file(f.path, f.content);
    }
    const blob = await zip.generateAsync({ type: 'blob' });
    triggerDownload(blob, 'designos-android-kotlin-project.zip');
  };

  return (
    <div className="fixed inset-0 z-50 bg-black/70 backdrop-blur-xs flex items-center justify-center p-4">
      <div className="w-full max-w-5xl h-[82vh] rounded-xl bg-white dark:bg-[#13161C] border border-neutral-200 dark:border-[#262B36] shadow-2xl flex flex-col overflow-hidden">
        <div className="px-5 py-3.5 border-b border-neutral-200 dark:border-[#262B36] flex items-center justify-between gap-4">
          <div className="flex items-center gap-2.5 min-w-0">
            <FileCode2 className="w-4 h-4 text-blue-500 shrink-0" />
            <div className="min-w-0">
              <h2 className="text-sm font-display font-bold truncate">
                Native Android Source (Kotlin + Jetpack Compose + Room)
              </h2>
              <p className="text-xs text-neutral-500 truncate">
                Open in Android Studio or run ./gradlew assembleDebug / bundleRelease to build APK & AAB locally.
              </p>
            </div>
          </div>
          <div className="flex items-center gap-2 shrink-0">
            <button
              disabled={files.length === 0}
              onClick={handleDownloadZip}
              className="px-3 py-1.5 rounded-lg bg-blue-600 hover:bg-blue-500 disabled:opacity-40 text-white text-xs font-semibold flex items-center gap-1.5"
            >
              <Download className="w-3.5 h-3.5" /> Download Android Studio ZIP
            </button>
            <button
              onClick={onClose}
              className="p-1.5 rounded-lg text-neutral-500 hover:text-neutral-900 dark:hover:text-white"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        </div>

        <div className="flex-1 flex min-h-0">
          <aside className="w-64 border-r border-neutral-200 dark:border-[#262B36] overflow-y-auto p-2 space-y-1 bg-neutral-50 dark:bg-[#0E1117]">
            {loading ? (
              <div className="p-4 text-xs text-neutral-500">Loading project files...</div>
            ) : (
              files.map((f) => (
                <button
                  key={f.path}
                  onClick={() => setSelectedPath(f.path)}
                  className={`w-full px-2.5 py-1.5 rounded-md text-left text-xs font-mono truncate transition-colors ${
                    activeFile?.path === f.path
                      ? 'bg-blue-600/15 text-blue-500 font-medium'
                      : 'text-neutral-600 dark:text-neutral-400 hover:bg-neutral-200/50 dark:hover:bg-[#1B1F27]'
                  }`}
                >
                  {f.path}
                </button>
              ))
            )}
          </aside>

          <div className="flex-1 flex flex-col min-w-0 bg-neutral-950 text-neutral-100">
            {activeFile && (
              <>
                <div className="px-4 py-2 border-b border-neutral-800 flex items-center justify-between text-xs">
                  <span className="font-mono text-neutral-400">{activeFile.path}</span>
                  <button
                    onClick={() => {
                      navigator.clipboard.writeText(activeFile.content);
                      setCopied(true);
                      setTimeout(() => setCopied(false), 1500);
                    }}
                    className="flex items-center gap-1 text-blue-400 hover:underline"
                  >
                    {copied ? <Check className="w-3.5 h-3.5" /> : <Copy className="w-3.5 h-3.5" />}
                    {copied ? 'Copied' : 'Copy'}
                  </button>
                </div>
                <pre className="flex-1 p-4 overflow-auto font-mono text-xs leading-relaxed">
                  {activeFile.content}
                </pre>
              </>
            )}
          </div>
        </div>
      </div>
    </div>
  );
};
