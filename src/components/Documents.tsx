
import { useState, useEffect, type FormEvent } from 'react';
import { createPortal } from 'react-dom';
import { User, Document, DocumentCategory } from '../types';
import { formatMSKDateTime, findUserById } from '../store';
import { supabase } from '../lib/supabase';
import SearchBar from './SearchBar';
import FileUpload, { FileDisplay } from './FileUpload';
import { formatFileSize } from '../utils/files';

interface DocumentsProps {
  user: User;
}

interface CloudDocument {
  id: string;
  name: string;
  category: DocumentCategory;
  uploaded_by: string;
  uploaded_at: string;
  file_name: string;
  file_size: number | null;
  file_type: string | null;
  file_path: string | null;
}

const BUCKET = 'synchron-files';

const categories: {
  id: DocumentCategory;
  label: string;
  icon: string;
}[] = [
  { id: 'contracts', label: 'Договорная документация', icon: '📝' },
  { id: 'reference', label: 'Информационно-справочные документы', icon: '📋' },
  { id: 'local_acts', label: 'Локальные нормативные акты', icon: '📜' },
  { id: 'org_orders', label: 'Организационно-распорядительные документы', icon: '📢' },
  { id: 'payments', label: 'Платёжные документы', icon: '💰' },
  { id: 'other', label: 'Разное', icon: '📁' },
];

function FileFormatIcon({ fileName }: { fileName: string }) {
  const extension =
    fileName.split('.').pop()?.toLowerCase() || '';

  const formats: Record<string, { label: string; color: string }> = {
    doc: { label: 'DOC', color: 'text-blue-600' },
    docx: { label: 'DOCX', color: 'text-blue-600' },
    pdf: { label: 'PDF', color: 'text-red-600' },
    xls: { label: 'XLS', color: 'text-green-600' },
    xlsx: { label: 'XLSX', color: 'text-green-600' },
    ppt: { label: 'PPT', color: 'text-orange-600' },
    pptx: { label: 'PPTX', color: 'text-orange-600' },
    jpg: { label: 'JPG', color: 'text-purple-600' },
    jpeg: { label: 'JPEG', color: 'text-purple-600' },
    png: { label: 'PNG', color: 'text-purple-600' },
    gif: { label: 'GIF', color: 'text-purple-600' },
    webp: { label: 'WEBP', color: 'text-purple-600' },
    txt: { label: 'TXT', color: 'text-gray-600' },
    csv: { label: 'CSV', color: 'text-green-600' },
    zip: { label: 'ZIP', color: 'text-amber-600' },
    rar: { label: 'RAR', color: 'text-amber-600' },
    mp3: { label: 'MP3', color: 'text-pink-600' },
    wav: { label: 'WAV', color: 'text-pink-600' },
    mp4: { label: 'MP4', color: 'text-indigo-600' },
  };

  const format = formats[extension];
  const label =
    format?.label ||
    (extension ? extension.slice(0, 5).toUpperCase() : 'FILE');
  const color = format?.color || 'text-gray-500';

  return (
    <div
      className={`relative w-12 h-14 flex-shrink-0 ${color}`}
      title={`Формат файла: ${label}`}
    >
      <svg
        viewBox="0 0 48 56"
        className="w-full h-full"
        fill="none"
      >
        <path
          d="M7 2.5H29L41 14.5V51.5C41 52.6 40.1 53.5 39 53.5H9C7.9 53.5 7 52.6 7 51.5V2.5Z"
          fill="white"
          stroke="currentColor"
          strokeWidth="2"
        />
        <path
          d="M29 2.5V14.5H41"
          stroke="currentColor"
          strokeWidth="2"
          strokeLinejoin="round"
        />
      </svg>

      <span className="absolute bottom-2 left-0 right-0 text-center text-[9px] font-extrabold tracking-tight">
        {label}
      </span>
    </div>
  );
}

function mapCloudDocument(doc: CloudDocument): Document {
  return {
    id: doc.id,
    name: doc.name,
    category: doc.category,
    uploadedBy: doc.uploaded_by,
    uploadedAt: doc.uploaded_at,
    fileName: doc.file_name,
    fileSize: doc.file_size ?? undefined,
    fileType: doc.file_type ?? undefined,
    storagePath: doc.file_path ?? undefined,
    fileData: undefined,
  };
}

export default function Documents({ user }: DocumentsProps) {
  const [activeCategory, setActiveCategory] =
    useState<DocumentCategory>('contracts');
  const [documents, setDocuments] = useState<Document[]>([]);
  const [allDocuments, setAllDocuments] = useState<Document[]>([]);
  const [showUpload, setShowUpload] = useState(false);
  const [searchQuery, setSearchQuery] = useState('');
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [darkTheme, setDarkTheme] = useState(
    document.documentElement.dataset.theme === 'dark'
  );

  useEffect(() => {
    const updateTheme = () => {
      setDarkTheme(
        document.documentElement.dataset.theme === 'dark'
      );
    };

    updateTheme();

    const observer = new MutationObserver(updateTheme);

    observer.observe(document.documentElement, {
      attributes: true,
      attributeFilter: ['data-theme'],
    });

    return () => observer.disconnect();
  }, []);

  const mobileText = darkTheme
    ? 'text-slate-100'
    : 'text-gray-800';

  const mobileMuted = darkTheme
    ? 'text-slate-400'
    : 'text-gray-500';

  const mobileCard = darkTheme
    ? 'bg-[#111a2d] border-[#263653] text-slate-100'
    : 'bg-white border-slate-200 text-gray-800';

  const loadDocuments = async () => {
    setLoading(true);
    setError('');

    const { data, error: loadError } = await supabase
      .from('documents')
      .select('*')
      .order('uploaded_at', { ascending: false });

    if (loadError) {
      console.error('Ошибка загрузки документов:', loadError);
      setError('Не удалось загрузить документы. Попробуйте обновить раздел.');
      setLoading(false);
      return;
    }

    const loaded = (data || []).map((item) =>
      mapCloudDocument(item as CloudDocument)
    );

    setAllDocuments(loaded);
    setLoading(false);
  };

  useEffect(() => {
    void loadDocuments();
  }, []);

  useEffect(() => {
    const query = searchQuery.trim().toLowerCase();

    if (query) {
      setDocuments(
        allDocuments.filter(
          (doc) =>
            doc.name.toLowerCase().includes(query) ||
            doc.fileName.toLowerCase().includes(query)
        )
      );
    } else {
      setDocuments(
        allDocuments.filter((doc) => doc.category === activeCategory)
      );
    }
  }, [activeCategory, searchQuery, allDocuments]);

  const handleDelete = async (doc: Document) => {
    const confirmed = window.confirm(
      `Удалить документ «${doc.name}»? Это действие нельзя отменить.`
    );

    if (!confirmed) return;

    setError('');

    const { error: dbError } = await supabase
      .from('documents')
      .delete()
      .eq('id', doc.id);

    if (dbError) {
      console.error('Ошибка удаления записи:', dbError);
      setError('Не удалось удалить документ. Проверьте права доступа.');
      return;
    }

    const cloudDoc = allDocuments.find((item) => item.id === doc.id);

    if (cloudDoc) {
      const storagePath =
        cloudDoc.storagePath ||
        `${doc.uploadedBy}/${doc.id}-${doc.fileName}`;

      const { error: storageError } = await supabase
        .storage
        .from(BUCKET)
        .remove([storagePath]);

      if (storageError) {
        console.error('Ошибка удаления файла из Storage:', storageError);
        setError(
          'Запись удалена, но файл не удалось удалить из хранилища.'
        );
      }
    }

    await loadDocuments();
  };

  const activeCategoryInfo = categories.find(
    (category) => category.id === activeCategory
  );

  return (
    <div
      className={`w-full max-w-full min-w-0 box-border overflow-x-hidden mx-auto min-h-full rounded-2xl md:max-w-6xl md:overflow-visible md:rounded-none ${
        darkTheme
          ? 'bg-[#090d1b] text-slate-100 md:bg-transparent md:text-gray-800'
          : 'bg-slate-50 text-gray-800 md:bg-transparent'
      }`}
    >
      <div className="flex flex-col lg:flex-row gap-4 md:gap-6">

        {/* Категории */}
        <div className="lg:w-72 flex-shrink-0 min-w-0">
          <div
            className={`rounded-xl border p-3 md:border-0 md:p-3 ${
              darkTheme
                ? 'bg-[#111a2d] border-[#263653] md:bg-transparent md:border-transparent'
                : 'bg-white border-slate-200 md:bg-transparent md:border-transparent'
            }`}
          >
            <h3 className={`hidden md:block font-semibold mb-3 px-2 ${
              darkTheme ? 'md:text-gray-800' : 'text-gray-800'
            }`}>
              Категории документов
            </h3>

            <div className="flex gap-2 overflow-x-auto overscroll-x-contain pb-1 md:flex-col md:overflow-visible md:pb-0">
              {categories.map((cat) => {
                const count = allDocuments.filter(
                  (doc) => doc.category === cat.id
                ).length;

                const selected = activeCategory === cat.id;

                return (
                  <button
                    key={cat.id}
                    onClick={() => {
                      setActiveCategory(cat.id);
                      setSearchQuery('');
                    }}
                    className={`flex flex-shrink-0 items-center gap-2 px-3 py-2.5 rounded-xl text-left transition text-sm border md:w-full md:rounded-lg md:py-2 ${
                      selected
                        ? 'bg-gradient-to-r from-indigo-500 to-purple-600 text-white border-transparent shadow-md md:from-indigo-50 md:to-purple-50 md:text-indigo-700 md:border-indigo-200 md:shadow-none'
                        : darkTheme
                          ? 'bg-[#172238] border-[#263653] text-slate-300 hover:bg-[#202e47] md:bg-transparent md:border-transparent md:text-gray-600 md:hover:bg-gray-50 md:hover:text-gray-800'
                          : 'bg-slate-50 border-slate-200 text-gray-600 hover:bg-gray-100 md:bg-transparent md:border-transparent md:hover:bg-gray-50 md:hover:text-gray-800'
                    }`}
                  >
                    <span className="text-base">{cat.icon}</span>
                    <span className="whitespace-nowrap md:flex-1 md:whitespace-normal">
                      {cat.label}
                    </span>
                    <span className={`text-xs rounded-full px-2 py-0.5 ${
                      selected
                        ? 'bg-white/20 text-white md:bg-indigo-100 md:text-indigo-700'
                        : darkTheme
                          ? 'bg-[#263653] text-slate-300 md:bg-gray-100 md:text-gray-500'
                          : 'bg-slate-200 text-gray-500'
                    }`}>
                      {count}
                    </span>
                  </button>
                );
              })}
            </div>
          </div>
        </div>

        {/* Содержимое */}
        <div className="flex-1 min-w-0 px-3 pb-3 md:px-0 md:pb-0">

          {/* Заголовок */}
          <div className="flex flex-col sm:flex-row sm:items-center justify-between mb-4 gap-3">
            <div className="min-w-0">
              <h3 className={`text-lg sm:text-xl font-bold break-words ${mobileText} md:text-gray-800`}>
                {searchQuery.trim()
                  ? `Результаты поиска: "${searchQuery}"`
                  : activeCategoryInfo?.label}
              </h3>

              <p className={`text-xs mt-1 ${mobileMuted} md:text-gray-500`}>
                Документов: {documents.length}
              </p>
            </div>

            <button
              onClick={() => setShowUpload(true)}
              className="w-full sm:w-auto px-4 py-3 md:py-2 bg-gradient-to-r from-indigo-500 to-purple-600 text-white rounded-xl md:rounded-lg hover:from-indigo-600 hover:to-purple-700 transition text-sm font-semibold shadow-md flex-shrink-0 active:scale-[0.98]"
            >
              + Добавить документ
            </button>
          </div>

          {/* Поиск */}
          <div className="mb-4 max-w-md">
            <SearchBar
              value={searchQuery}
              onChange={setSearchQuery}
              placeholder="Поиск документов..."
            />
          </div>

          {error && (
            <div className="mb-4 p-3 rounded-xl bg-red-50 border border-red-200 text-red-700 text-sm break-words">
              {error}
            </div>
          )}

          {/* Загрузка */}
          {loading ? (
            <div className={`text-center py-12 rounded-xl border ${mobileCard} md:bg-white md:border-transparent`}>
              <p className={mobileMuted}>Загрузка документов...</p>
            </div>
          ) : documents.length === 0 ? (
            <div className={`text-center py-12 rounded-xl border ${mobileCard} md:bg-white md:border-transparent`}>
              <div className="text-4xl mb-3">📂</div>
              <p className={`font-medium ${mobileText} md:text-gray-700`}>
                Документов пока нет
              </p>
              <p className={`text-sm mt-1 ${mobileMuted} md:text-gray-500`}>
                В этой категории пока нет файлов
              </p>
            </div>
          ) : (
            <div className="space-y-2 max-h-[65vh] min-h-[220px] overflow-y-auto overscroll-contain pr-1 md:pr-2">
              {documents.map((doc) => {
                const uploader = findUserById(doc.uploadedBy);
                const size = doc.fileSize
                  ? formatFileSize(doc.fileSize)
                  : '';

                return (
                  <div
                    key={doc.id}
                    className={`rounded-xl border p-3 sm:p-4 flex flex-wrap sm:flex-nowrap items-center gap-3 sm:gap-4 transition hover:shadow-md ${
                      mobileCard
                    } md:bg-white md:border-transparent md:text-gray-800`}
                  >
                    <FileFormatIcon fileName={doc.fileName} />

                    <div className="flex-1 min-w-0">
                      <p className={`font-semibold break-words md:text-gray-800 ${
                        darkTheme ? 'text-slate-100' : 'text-gray-800'
                      }`}>
                        {doc.name}
                      </p>

                      <p className={`text-xs mt-1 truncate ${mobileMuted} md:text-gray-500`}>
                        {doc.fileName}
                      </p>

                      <div className={`flex flex-wrap items-center gap-x-2 gap-y-1 text-xs mt-2 ${mobileMuted} md:text-gray-500`}>
                        <span>{uploader?.name || 'Сотрудник'}</span>
                        <span>•</span>
                        <span>{formatMSKDateTime(doc.uploadedAt)}</span>
                        {size && (
                          <>
                            <span>•</span>
                            <span>{size}</span>
                          </>
                        )}
                      </div>
                    </div>

                    <div className="w-full sm:w-auto flex items-center justify-end gap-3 border-t pt-2 sm:border-0 sm:pt-0 border-slate-200/20">
                      <CloudFileActions
                        document={doc}
                        darkTheme={darkTheme}
                      />

                      {(doc.uploadedBy === user.id ||
                        user.role === 'director' ||
                        user.role === 'admin') && (
                        <button
                          onClick={() => void handleDelete(doc)}
                          className="text-gray-400 hover:text-red-500 transition p-2 rounded-lg hover:bg-red-50/10"
                          title="Удалить документ"
                          aria-label="Удалить документ"
                        >
                          <svg
                            className="w-5 h-5"
                            fill="none"
                            viewBox="0 0 24 24"
                            stroke="currentColor"
                          >
                            <path
                              strokeLinecap="round"
                              strokeLinejoin="round"
                              strokeWidth={2}
                              d="M19 7l-.867 12.142A2 2 0 0116.138 21H7.862a2 2 0 01-1.995-1.858L5 7m5 4v6m4-6v6m1-10V4a1 1 0 00-1-1h-4a1 1 0 00-1 1v3M4 7h16"
                            />
                          </svg>
                        </button>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      </div>

      {showUpload && (
        <UploadDocModal
          user={user}
          category={activeCategory}
          darkTheme={darkTheme}
          onClose={() => setShowUpload(false)}
          onUploaded={async () => {
            setShowUpload(false);
            await loadDocuments();
          }}
        />
      )}
    </div>
  );
}

function CloudFileActions({
  document: doc,
  darkTheme,
}: {
  document: Document;
  darkTheme: boolean;
}) {
  const [busy, setBusy] = useState(false);
  const [previewUrl, setPreviewUrl] = useState<string | null>(null);
  const [previewType, setPreviewType] = useState('');
  const [previewName, setPreviewName] = useState('');

  useEffect(() => {
    return () => {
      if (previewUrl) {
        URL.revokeObjectURL(previewUrl);
      }
    };
  }, [previewUrl]);

  const getFileBlob = async (): Promise<Blob | null> => {
    const path =
      doc.storagePath || `${doc.uploadedBy}/${doc.id}-${doc.fileName}`;

    const { data, error } = await supabase
      .storage
      .from(BUCKET)
      .download(path);

    if (error || !data) {
      console.error('Ошибка скачивания файла:', error);
      window.alert('Не удалось получить файл из хранилища.');
      return null;
    }

    return data;
  };

  const handlePreview = async () => {
    if (busy) return;

    setBusy(true);

    try {
      const blob = await getFileBlob();
      if (!blob) return;

      const url = URL.createObjectURL(blob);

      setPreviewType(blob.type || doc.fileType || '');
      setPreviewName(doc.fileName);
      setPreviewUrl(url);
    } finally {
      setBusy(false);
    }
  };

  const handleClosePreview = () => {
    setPreviewUrl(null);
    setPreviewType('');
    setPreviewName('');
  };

  const handleDownload = async () => {
    if (busy) return;

    setBusy(true);

    try {
      const blob = await getFileBlob();
      if (!blob) return;

      const url = URL.createObjectURL(blob);
      const link = window.document.createElement('a');

      link.href = url;
      link.download = doc.fileName;

      window.document.body.appendChild(link);
      link.click();
      link.remove();

      window.setTimeout(() => URL.revokeObjectURL(url), 60000);
    } finally {
      setBusy(false);
    }
  };

  const handlePrint = async () => {
    if (busy) return;

    const printWindow = window.open('', '_blank');

    if (!printWindow) {
      window.alert('Разрешите открытие всплывающих окон для печати.');
      return;
    }

    setBusy(true);

    try {
      const blob = await getFileBlob();

      if (!blob) {
        printWindow.close();
        return;
      }

      const url = URL.createObjectURL(blob);
      printWindow.location.href = url;

      printWindow.onload = () => {
        printWindow.print();
      };

      window.setTimeout(() => URL.revokeObjectURL(url), 120000);
    } finally {
      setBusy(false);
    }
  };

  const isPdf =
    previewType === 'application/pdf' ||
    previewName.toLowerCase().endsWith('.pdf');

  const isImage = previewType.startsWith('image/');
  const isAudio = previewType.startsWith('audio/');
  const isVideo = previewType.startsWith('video/');
  const isText = previewType.startsWith('text/');

  return (
    <>
      <div className="flex items-center gap-2 flex-shrink-0">
        <button
          onClick={() => void handlePreview()}
          disabled={busy}
          className="text-gray-400 hover:text-indigo-500 transition p-2 rounded-lg hover:bg-indigo-50/10 disabled:opacity-40"
          title="Открыть документ"
          aria-label="Открыть документ"
        >
          <svg
            className="w-5 h-5"
            fill="none"
            viewBox="0 0 24 24"
            stroke="currentColor"
          >
            <path
              strokeLinecap="round"
              strokeLinejoin="round"
              strokeWidth={2}
              d="M1 12s4-7 11-7 11 7 11 7-4 7-11 7S1 12 1 12z"
            />
            <circle cx="12" cy="12" r="3" strokeWidth={2} />
          </svg>
        </button>

        <button
          onClick={() => void handleDownload()}
          disabled={busy}
          className="text-gray-400 hover:text-indigo-500 transition p-2 rounded-lg hover:bg-indigo-50/10 disabled:opacity-40"
          title="Скачать"
          aria-label="Скачать"
        >
          <svg
            className="w-5 h-5"
            fill="none"
            viewBox="0 0 24 24"
            stroke="currentColor"
          >
            <path
              strokeLinecap="round"
              strokeLinejoin="round"
              strokeWidth={2}
              d="M4 16v1a3 3 0 003 3h10a3 3 0 003-3v-1m-4-4l-4 4m0 0l-4-4m4 4V4"
            />
          </svg>
        </button>

        <button
          onClick={() => void handlePrint()}
          disabled={busy}
          className="text-gray-400 hover:text-green-500 transition p-2 rounded-lg hover:bg-green-50/10 disabled:opacity-40"
          title="Печать"
          aria-label="Печать"
        >
          <svg
            className="w-5 h-5"
            fill="none"
            viewBox="0 0 24 24"
            stroke="currentColor"
          >
            <path
              strokeLinecap="round"
              strokeLinejoin="round"
              strokeWidth={2}
              d="M17 17h2a2 2 0 002-2v-4a2 2 0 00-2-2H5a2 2 0 00-2 2v4a2 2 0 002 2h2m2 4h6a2 2 0 002-2v-4H9v4zm8-12V5a2 2 0 00-2-2H9a2 2 0 00-2 2v4h10z"
            />
          </svg>
        </button>
      </div>

      {previewUrl && createPortal(
        <div className="fixed inset-0 z-[9999] bg-black/75 backdrop-blur-sm flex items-center justify-center p-0 sm:p-6">
          <div className={`rounded-none sm:rounded-xl shadow-2xl w-full max-w-5xl h-full sm:h-auto sm:max-h-[95vh] flex flex-col overflow-hidden ${
            darkTheme
              ? 'bg-[#111a2d] text-slate-100 sm:bg-white sm:text-gray-800'
              : 'bg-white text-gray-800'
          }`}>
            <div className={`flex items-center justify-between gap-3 p-4 border-b ${
              darkTheme
                ? 'border-[#263653] sm:border-gray-200'
                : 'border-gray-200'
            }`}>
              <p className="font-semibold truncate">
                {previewName}
              </p>

              <button
                onClick={handleClosePreview}
                className="text-gray-400 hover:text-red-500 text-3xl leading-none px-2 flex-shrink-0"
                title="Закрыть"
              >
                ×
              </button>
            </div>

            <div className="flex-1 min-h-0 overflow-auto bg-gray-100 flex items-center justify-center p-3">
              {isImage ? (
                <img
                  src={previewUrl}
                  alt={previewName}
                  className="max-w-full max-h-[75vh] object-contain"
                />
              ) : isPdf ? (
                <iframe
                  src={previewUrl}
                  title={previewName}
                  className="w-full h-[75vh] bg-white"
                />
              ) : isAudio ? (
                <audio
                  controls
                  src={previewUrl}
                  className="w-full max-w-xl"
                />
              ) : isVideo ? (
                <video
                  controls
                  src={previewUrl}
                  className="max-w-full max-h-[75vh]"
                />
              ) : isText ? (
                <iframe
                  src={previewUrl}
                  title={previewName}
                  className="w-full h-[75vh] bg-white"
                />
              ) : (
                <div className="text-center p-6">
                  <div className="text-5xl mb-4">📄</div>

                  <p className="text-gray-700 font-medium mb-2">
                    Предпросмотр этого формата не поддерживается
                  </p>

                  <p className="text-gray-500 text-sm mb-4">
                    Скачайте файл, чтобы открыть его на устройстве.
                  </p>

                  <button
                    onClick={() => void handleDownload()}
                    disabled={busy}
                    className="px-5 py-3 bg-indigo-600 text-white rounded-lg hover:bg-indigo-700 disabled:opacity-50"
                  >
                    Скачать файл
                  </button>
                </div>
              )}
            </div>
          </div>
        </div>,
        document.body
      )}
    </>
  );
}

function UploadDocModal({
  user,
  category,
  darkTheme,
  onClose,
  onUploaded,
}: {
  user: User;
  category: DocumentCategory;
  darkTheme: boolean;
  onClose: () => void;
  onUploaded: () => Promise<void>;
}) {
  const [name, setName] = useState('');
  const [selectedFile, setSelectedFile] = useState<File | null>(null);
  const [uploading, setUploading] = useState(false);
  const [error, setError] = useState('');

  const handleFileSelect = (file: File) => {
    setSelectedFile(file);

    if (!name) {
      setName(file.name.replace(/\.[^/.]+$/, ''));
    }
  };

  const handleSubmit = async (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();

    if (!name.trim() || !selectedFile || uploading) return;

    setUploading(true);
    setError('');

    let uploadedPath = '';

    try {
      const documentId = crypto.randomUUID();

      const extension =
        selectedFile.name.match(/\.([a-zA-Z0-9]+)$/)?.[1]?.toLowerCase() ||
        'bin';

      uploadedPath = `${user.id}/${documentId}.${extension}`;

      const { error: uploadError } = await supabase
        .storage
        .from(BUCKET)
        .upload(uploadedPath, selectedFile, {
          upsert: false,
          contentType: selectedFile.type || 'application/octet-stream',
        });

      if (uploadError) {
        throw new Error(`Не удалось загрузить файл: ${uploadError.message}`);
      }

      const { error: insertError } = await supabase
        .from('documents')
        .insert({
          id: documentId,
          name: name.trim(),
          category,
          uploaded_by: user.id,
          file_name: selectedFile.name,
          file_size: selectedFile.size,
          file_type: selectedFile.type || null,
          file_path: uploadedPath,
        });

      if (insertError) {
        await supabase.storage.from(BUCKET).remove([uploadedPath]);
        uploadedPath = '';

        throw new Error(
          `Файл загружен, но запись не сохранена: ${insertError.message}`
        );
      }

      await onUploaded();
    } catch (err) {
      console.error('Ошибка добавления документа:', err);

      setError(
        err instanceof Error
          ? err.message
          : 'Не удалось добавить документ. Попробуйте ещё раз.'
      );
    } finally {
      setUploading(false);
    }
  };

  return (
    <div className="fixed inset-0 bg-black/60 backdrop-blur-sm z-[100] flex items-center justify-center p-0 sm:p-4">
      <div className={`rounded-none sm:rounded-2xl w-full max-w-md h-full sm:h-auto sm:max-h-[95vh] overflow-y-auto p-5 sm:p-6 ${
        darkTheme
          ? 'bg-[#111a2d] text-slate-100 sm:bg-white sm:text-gray-800'
          : 'bg-white text-gray-800'
      }`}>
        <div className="flex items-center justify-between gap-3 mb-5">
          <h3 className="text-xl font-bold">
            Добавить документ
          </h3>

          <button
            type="button"
            onClick={onClose}
            disabled={uploading}
            className="text-gray-400 hover:text-red-500 text-3xl leading-none px-2 sm:hidden"
            aria-label="Закрыть"
          >
            ×
          </button>
        </div>

        <form onSubmit={handleSubmit} className="space-y-4">
          <div>
            <label className={`block text-sm mb-2 ${
              darkTheme ? 'text-slate-300 sm:text-gray-700' : 'text-gray-700'
            }`}>
              Файл
            </label>

            <FileUpload onFileSelect={handleFileSelect} />

            {selectedFile && (
              <div className="mt-3">
                <FileDisplay
                  file={{
                    name: selectedFile.name,
                    size: selectedFile.size,
                  }}
                  onRemove={() => setSelectedFile(null)}
                />
              </div>
            )}
          </div>

          <div>
            <label className={`block text-sm mb-2 ${
              darkTheme ? 'text-slate-300 sm:text-gray-700' : 'text-gray-700'
            }`}>
              Название документа
            </label>

            <input
              type="text"
              value={name}
              onChange={(e) => setName(e.target.value)}
              className={`w-full px-3 py-3 border rounded-xl focus:outline-none focus:ring-2 focus:ring-indigo-400 ${
                darkTheme
                  ? 'bg-[#172238] border-[#35445f] text-slate-100 placeholder:text-slate-500 sm:bg-white sm:border-gray-300 sm:text-gray-800'
                  : 'bg-white border-gray-300 text-gray-800'
              }`}
              required
            />
          </div>

          {error && (
            <div className="p-3 rounded-lg bg-red-50 border border-red-200 text-red-700 text-sm break-words">
              {error}
            </div>
          )}

          <div className="flex flex-col-reverse sm:flex-row gap-3 pt-2">
            <button
              type="button"
              onClick={onClose}
              disabled={uploading}
              className={`flex-1 py-3 border rounded-xl transition disabled:opacity-50 ${
                darkTheme
                  ? 'border-[#35445f] text-slate-300 hover:bg-[#172238] sm:border-gray-300 sm:text-gray-700 sm:hover:bg-gray-50'
                  : 'border-gray-300 text-gray-700 hover:bg-gray-50'
              }`}
            >
              Отмена
            </button>

            <button
              type="submit"
              className="flex-1 py-3 bg-gradient-to-r from-indigo-500 to-purple-600 text-white rounded-xl hover:from-indigo-600 hover:to-purple-700 transition font-medium shadow-md disabled:opacity-50"
              disabled={!selectedFile || !name.trim() || uploading}
            >
              {uploading ? 'Загрузка...' : 'Загрузить'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
