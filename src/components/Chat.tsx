import { useState, useEffect, useRef, useCallback } from 'react';
import type { ChangeEvent, FormEvent } from 'react';
import { User } from '../types';
import { supabase } from '../lib/supabase';
import SearchBar from './SearchBar';
import {
  formatFileSize,
  getFileIcon,
  isAllowedFile,
} from '../utils/files';
import { formatMSKDateTime } from '../store';

interface ChatProps {
  user: User;
}

interface Contact {
  id: string;
  full_name: string;
  email: string;
  role: 'director' | 'admin' | 'employee';
}

interface ChatAttachment {
  name: string;
  size: number;
  type: string;
  file_path: string;
}

interface ChatMessage {
  id: string;
  sender_id: string;
  receiver_id: string;
  text: string;
  timestamp: string;
  read: boolean;
  attachment: ChatAttachment | null;
}

const MAX_FILE_SIZE = 25 * 1024 * 1024;

function getInitials(fullName?: string): string {
  const parts = (fullName || '').trim().split(/\s+/).filter(Boolean);

  if (parts.length === 0) return '?';
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();

  return (
    parts[0].charAt(0) +
    parts[parts.length - 1].charAt(0)
  ).toUpperCase();
}

function isAudioFile(filename: string): boolean {
  return /\.(mp3|wav|m4a|aac|ogg|flac|opus|amr|3gp|webm)$/i.test(filename);
}

function isImageFile(filename: string): boolean {
  return /\.(jpg|jpeg|png|gif|webp)$/i.test(filename);
}

function getAudioMimeType(filename: string, originalType?: string): string {
  const extension = filename.split('.').pop()?.toLowerCase();

  const mimeTypes: Record<string, string> = {
    mp3: 'audio/mpeg',
    wav: 'audio/wav',
    m4a: 'audio/mp4',
    mp4: 'audio/mp4',
    aac: 'audio/aac',
    ogg: 'audio/ogg',
    opus: 'audio/ogg',
    flac: 'audio/flac',
    amr: 'audio/amr',
    '3gp': 'audio/3gpp',
    webm: 'audio/webm',
  };

  return mimeTypes[extension || ''] ||
    originalType ||
    'application/octet-stream';
}

function ChatAttachmentPreview({ file }: { file: ChatAttachment }) {
  const [imageUrl, setImageUrl] = useState<string | null>(null);
  const [imageError, setImageError] = useState(false);
  const [imageOpen, setImageOpen] = useState(false);
  const [previewUrl, setPreviewUrl] = useState<string | null>(null);
  const [previewText, setPreviewText] = useState('');
  const [previewType, setPreviewType] = useState('');
  const [loadingPreview, setLoadingPreview] = useState(false);

  const ext = file.name.split('.').pop()?.toLowerCase() || '';
  const imageFile = ['jpg', 'jpeg', 'png', 'gif', 'webp'].includes(ext);

  useEffect(() => {
    if (!imageFile) return;

    let cancelled = false;

    const loadImage = async () => {
      const { data, error } = await supabase.storage
        .from('synchron-chat')
        .createSignedUrl(file.file_path, 3600);

      if (cancelled) return;

      if (error || !data?.signedUrl) {
        setImageError(true);
        return;
      }

      setImageUrl(data.signedUrl);
    };

    loadImage();

    return () => {
      cancelled = true;
    };
  }, [file.file_path, imageFile]);

  useEffect(() => {
    if (!imageOpen && !previewUrl) return;

    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        setImageOpen(false);

        if (previewUrl) URL.revokeObjectURL(previewUrl);

        setPreviewUrl(null);
        setPreviewText('');
        setPreviewType('');
      }
    };

    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [imageOpen, previewUrl]);

  if (imageFile) {
    return (
      <>
        {imageError ? (
          <p className="text-xs text-red-500">Не удалось загрузить изображение</p>
        ) : !imageUrl ? (
          <p className="text-xs opacity-70">Загрузка изображения...</p>
        ) : (
          <button
            type="button"
            onClick={() => setImageOpen(true)}
            className="block mt-2 max-w-full rounded-xl overflow-hidden"
            title="Открыть изображение"
          >
            <img
              src={imageUrl}
              alt={file.name}
              loading="lazy"
              className="block max-w-[220px] max-h-[220px] w-auto h-auto object-contain rounded-xl"
            />
          </button>
        )}

        {imageOpen && imageUrl && (
          <div
            className="fixed inset-0 z-[200] bg-black/95 flex items-center justify-center p-2"
            onClick={() => setImageOpen(false)}
          >
            <button
              type="button"
              onClick={(e) => {
                e.stopPropagation();
                setImageOpen(false);
              }}
              className="fixed top-4 right-4 z-[220] w-12 h-12 rounded-full bg-white text-black text-4xl font-bold flex items-center justify-center shadow-lg"
              aria-label="Закрыть изображение"
              title="Закрыть"
            >
              ×
            </button>
            <img
              src={imageUrl}
              alt={file.name}
              onClick={(e) => e.stopPropagation()}
              className="max-w-full max-h-[90vh] object-contain"
            />
          </div>
        )}
      </>
    );
  }

  const getMimeType = (name: string, originalType: string) => {
    const extension = name.split('.').pop()?.toLowerCase() || '';

    const types: Record<string, string> = {
      pdf: 'application/pdf',
      mp4: 'video/mp4',
      mov: 'video/quicktime',
      webm: 'video/webm',
      mp3: 'audio/mpeg',
      wav: 'audio/wav',
      m4a: 'audio/mp4',
      aac: 'audio/aac',
      ogg: 'audio/ogg',
      opus: 'audio/ogg',
      flac: 'audio/flac',
      txt: 'text/plain',
      csv: 'text/csv',
      json: 'application/json',
      xml: 'application/xml',
      md: 'text/markdown',
      log: 'text/plain',
    };

    return types[extension] || originalType || 'application/octet-stream';
  };

  const openPreview = async () => {
    if (loadingPreview) return;

    setLoadingPreview(true);

    try {
      const { data, error } = await supabase.storage
        .from('synchron-chat')
        .download(file.file_path);

      if (error || !data) throw error || new Error('Файл не найден');

      const mime = getMimeType(file.name, data.type || file.type);
      const extension = file.name.split('.').pop()?.toLowerCase() || '';

      const isText =
        mime.startsWith('text/') ||
        ['json', 'xml', 'csv', 'md', 'log'].includes(extension);

      if (isText) setPreviewText(await data.text());

      const blob = mime === 'application/pdf'
        ? new Blob([data], { type: 'application/pdf' })
        : data;

      setPreviewType(mime);
      setPreviewUrl(URL.createObjectURL(blob));
    } catch (error) {
      console.error('Ошибка просмотра вложения:', error);
      alert('Не удалось открыть файл для просмотра');
    } finally {
      setLoadingPreview(false);
    }
  };

  const isPdf = previewType === 'application/pdf';
  const isVideo = previewType.startsWith('video/');
  const isAudio = previewType.startsWith('audio/');
  const isText =
    previewType.startsWith('text/') ||
    ['application/json', 'application/xml'].includes(previewType);

  return (
    <>
      <button
        type="button"
        onClick={openPreview}
        disabled={loadingPreview}
        className="p-1.5 rounded-lg hover:bg-black/5 transition disabled:opacity-40"
        title="Просмотреть файл"
      >
        {loadingPreview ? (
          <span className="text-xs">...</span>
        ) : (
          <svg className="w-5 h-5" fill="none" viewBox="0 0 24 24" stroke="currentColor">
            <path
              strokeLinecap="round"
              strokeLinejoin="round"
              strokeWidth={2}
              d="M2.25 12s3.5-7 9.75-7 9.75 7 9.75 7-3.5 7-9.75 7-9.75-7-9.75-7z"
            />
            <circle cx="12" cy="12" r="3" strokeWidth={2} />
          </svg>
        )}
      </button>

      {previewUrl && (
        <div
          className="fixed inset-0 z-[200] bg-black/90 flex items-center justify-center p-2"
          onClick={() => {
            URL.revokeObjectURL(previewUrl);
            setPreviewUrl(null);
          }}
        >
          <div
            className="bg-white rounded-2xl w-full max-w-5xl h-[92vh] flex flex-col overflow-hidden"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between gap-3 p-3 border-b border-gray-200 flex-shrink-0">
              <p className="text-gray-800 text-sm font-medium truncate flex-1">
                {file.name}
              </p>
              <button
                type="button"
                onClick={() => {
                  URL.revokeObjectURL(previewUrl);
                  setPreviewUrl(null);
                }}
                className="w-10 h-10 rounded-full bg-gray-100 text-gray-800 text-3xl flex items-center justify-center"
                aria-label="Закрыть"
              >
                ×
              </button>
            </div>

            <div className="flex-1 min-h-0 overflow-auto bg-gray-100 flex items-center justify-center p-2">
              {isPdf && (
                <iframe src={previewUrl} title={file.name} className="w-full h-full bg-white border-0" />
              )}
              {isVideo && (
                <video src={previewUrl} controls playsInline className="max-w-full max-h-full" />
              )}
              {isAudio && <audio src={previewUrl} controls className="w-full max-w-xl" />}
              {isText && (
                <pre className="w-full h-full bg-white p-4 text-gray-800 text-sm whitespace-pre-wrap break-words overflow-auto">
                  {previewText}
                </pre>
              )}
              {!isPdf && !isVideo && !isAudio && !isText && (
                <p className="text-gray-700 p-8 text-center">
                  Предпросмотр этого формата пока не поддерживается
                </p>
              )}
            </div>
          </div>
        </div>
      )}
    </>
  );
}

function AudioAttachment({ file }: { file: ChatAttachment }) {
  const [audioUrl, setAudioUrl] = useState<string | null>(null);
  const [audioError, setAudioError] = useState(false);
  const audioMimeType = getAudioMimeType(file.name, file.type);

  useEffect(() => {
    let cancelled = false;

    const loadAudio = async () => {
      const { data, error } = await supabase.storage
        .from('synchron-chat')
        .createSignedUrl(file.file_path, 3600);

      if (cancelled) return;

      if (error || !data?.signedUrl) {
        setAudioError(true);
        return;
      }

      setAudioUrl(data.signedUrl);
    };

    loadAudio();

    return () => {
      cancelled = true;
    };
  }, [file.file_path]);

  if (audioError) {
    return <p className="text-xs text-red-500 mt-2">Не удалось загрузить или воспроизвести аудио</p>;
  }

  if (!audioUrl) {
    return <p className="text-xs opacity-70 mt-2">Загрузка аудио...</p>;
  }

  return (
    <audio
      controls
      playsInline
      preload="none"
      className="w-full mt-2"
      onError={() => setAudioError(true)}
    >
      <source src={audioUrl} type={audioMimeType} />
      Ваш браузер не поддерживает воспроизведение аудио.
    </audio>
  );
}

export default function Chat({ user }: ChatProps) {
  const [contacts, setContacts] = useState<Contact[]>([]);
  const [selectedUser, setSelectedUser] = useState<string | null>(null);
  const [messages, setMessages] = useState<ChatMessage[]>([]);
  const [messageText, setMessageText] = useState('');
  const [contactSearch, setContactSearch] = useState('');
  const [messageSearch, setMessageSearch] = useState('');
  const [attachment, setAttachment] = useState<File | null>(null);
  const [attachmentPreviewUrl, setAttachmentPreviewUrl] = useState<string | null>(null);
  const [unreadCounts, setUnreadCounts] = useState<Record<string, number>>({});
  const [loading, setLoading] = useState(false);
  const [sending, setSending] = useState(false);
  const [isRecording, setIsRecording] = useState(false);
  const [recordingTime, setRecordingTime] = useState(0);

  const mediaRecorderRef = useRef<MediaRecorder | null>(null);
  const recordingStreamRef = useRef<MediaStream | null>(null);
  const recordingChunksRef = useRef<Blob[]>([]);
  const recordingStartRef = useRef<number>(0);
  const recordingTimerRef = useRef<ReturnType<typeof setInterval> | null>(null);

  const fileInputRef = useRef<HTMLInputElement>(null);
  const messagesContainerRef = useRef<HTMLDivElement>(null);
  const messageInputRef = useRef<HTMLTextAreaElement>(null);
  const shouldAutoScrollRef = useRef(true);
  const previousLastMessageIdRef = useRef<string | null>(null);

  // Автоматическое изменение высоты поля ввода.
  useEffect(() => {
    const textarea = messageInputRef.current;
    if (!textarea) return;

    textarea.style.height = 'auto';

    const maxHeight = 140;
    const newHeight = Math.min(textarea.scrollHeight, maxHeight);

    textarea.style.height = `${newHeight}px`;
    textarea.style.overflowY =
      textarea.scrollHeight > maxHeight ? 'auto' : 'hidden';
  }, [messageText]);

  const selectedContact = contacts.find(
    (contact) => contact.id === selectedUser
  );

  const filteredContacts = contacts.filter((contact) => {
    const query = contactSearch.trim().toLowerCase();
    if (!query) return true;

    return (
      contact.full_name.toLowerCase().includes(query) ||
      contact.email.toLowerCase().includes(query)
    );
  });

  const filteredMessages = messages.filter((message) => {
    const query = messageSearch.trim().toLowerCase();
    if (!query) return true;

    return (
      message.text.toLowerCase().includes(query) ||
      message.attachment?.name.toLowerCase().includes(query)
    );
  });

  useEffect(() => {
    if (!attachment || !isAudioFile(attachment.name)) {
      setAttachmentPreviewUrl(null);
      return;
    }

    const url = URL.createObjectURL(attachment);
    setAttachmentPreviewUrl(url);

    return () => URL.revokeObjectURL(url);
  }, [attachment]);

  useEffect(() => {
    return () => {
      if (recordingTimerRef.current) clearInterval(recordingTimerRef.current);
      recordingStreamRef.current?.getTracks().forEach(track => track.stop());
    };
  }, []);

  const loadContacts = useCallback(async () => {
    const { data, error } = await supabase.rpc('get_chat_contacts');

    if (error) {
      console.error('Ошибка загрузки сотрудников:', error);
      alert('Не удалось загрузить список сотрудников');
      return;
    }

    setContacts((data || []) as Contact[]);
  }, []);

  const loadUnreadCounts = useCallback(async () => {
    const { data, error } = await supabase
      .from('chat_messages')
      .select('sender_id')
      .eq('receiver_id', user.id)
      .eq('read', false);

    if (error) {
      console.error('Ошибка загрузки непрочитанных сообщений:', error);
      return;
    }

    const counts: Record<string, number> = {};

    (data || []).forEach((message) => {
      counts[message.sender_id] = (counts[message.sender_id] || 0) + 1;
    });

    setUnreadCounts(counts);
  }, [user.id]);

  const loadMessages = useCallback(async () => {
    if (!selectedUser) return;

    const { data, error } = await supabase
      .from('chat_messages')
      .select('*')
      .or(
        `and(sender_id.eq.${user.id},receiver_id.eq.${selectedUser}),and(sender_id.eq.${selectedUser},receiver_id.eq.${user.id})`
      )
      .order('timestamp', { ascending: true });

    if (error) {
      console.error('Ошибка загрузки сообщений:', error);
      return;
    }

    setMessages((data || []) as ChatMessage[]);
  }, [selectedUser, user.id]);

  const markAsRead = useCallback(async () => {
    if (!selectedUser) return;

    const { error } = await supabase
      .from('chat_messages')
      .update({ read: true })
      .eq('sender_id', selectedUser)
      .eq('receiver_id', user.id)
      .eq('read', false);

    if (error) {
      console.error('Ошибка отметки прочтения:', error);
      return;
    }

    await loadUnreadCounts();
  }, [selectedUser, user.id, loadUnreadCounts]);

  useEffect(() => {
    loadContacts();
    loadUnreadCounts();
  }, [loadContacts, loadUnreadCounts]);

  useEffect(() => {
    if (!selectedUser) {
      setMessages([]);
      previousLastMessageIdRef.current = null;
      return;
    }

    let cancelled = false;

    const refresh = async () => {
      await loadMessages();
      if (!cancelled) await markAsRead();
    };

    refresh();

    const interval = window.setInterval(async () => {
      if (!cancelled) {
        await loadMessages();
        await markAsRead();
      }
    }, 3000);

    return () => {
      cancelled = true;
      window.clearInterval(interval);
    };
  }, [selectedUser, loadMessages, markAsRead, loadUnreadCounts]);

  useEffect(() => {
    if (messages.length === 0) return;

    const lastMessage = messages[messages.length - 1];
    const previousId = previousLastMessageIdRef.current;

    if (previousId === null) {
      previousLastMessageIdRef.current = lastMessage.id;

      if (shouldAutoScrollRef.current) {
        requestAnimationFrame(() => {
          const container = messagesContainerRef.current;
          if (container && shouldAutoScrollRef.current) {
            container.scrollTop = container.scrollHeight;
          }
        });
      }
      return;
    }

    if (previousId === lastMessage.id) return;

    previousLastMessageIdRef.current = lastMessage.id;

    if (shouldAutoScrollRef.current) {
      requestAnimationFrame(() => {
        const container = messagesContainerRef.current;
        if (container && shouldAutoScrollRef.current) {
          container.scrollTop = container.scrollHeight;
        }
      });
    }
  }, [messages]);

  const handleFileAttach = (e: ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;

    if (!isAllowedFile(file.name)) {
      alert('Формат файла не поддерживается');
      e.target.value = '';
      return;
    }

    if (file.size > MAX_FILE_SIZE) {
      alert('Максимальный размер файла — 25 МБ');
      e.target.value = '';
      return;
    }

    setAttachment(file);
    e.target.value = '';
  };

  const startRecording = async () => {
    try {
      if (!navigator.mediaDevices?.getUserMedia || !window.MediaRecorder) {
        alert('Запись голоса не поддерживается этим браузером.');
        return;
      }

      if (attachment) {
        alert('Сначала отправьте или удалите текущее вложение.');
        return;
      }

      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      recordingStreamRef.current = stream;
      recordingChunksRef.current = [];

      const isIOS =
        /iPad|iPhone|iPod/.test(navigator.userAgent) ||
        (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);

      const mimeTypes = isIOS
        ? ['audio/mp4', 'audio/webm;codecs=opus', 'audio/ogg;codecs=opus']
        : ['audio/webm;codecs=opus', 'audio/mp4', 'audio/ogg;codecs=opus'];

      const supportedType = mimeTypes.find(type =>
        MediaRecorder.isTypeSupported(type)
      );

      if (isIOS && supportedType !== 'audio/mp4') {
        alert('Ваш браузер не поддерживает запись в MP4/AAC. Запись отменена, чтобы избежать несовместимого формата.');
        stream.getTracks().forEach(track => track.stop());
        recordingStreamRef.current = null;
        return;
      }

      const recorder = supportedType
        ? new MediaRecorder(stream, { mimeType: supportedType })
        : new MediaRecorder(stream);

      mediaRecorderRef.current = recorder;

      recorder.ondataavailable = event => {
        if (event.data.size > 0) recordingChunksRef.current.push(event.data);
      };

      recorder.onerror = () => {
        if (recordingTimerRef.current) {
          clearInterval(recordingTimerRef.current);
          recordingTimerRef.current = null;
        }

        recordingStreamRef.current?.getTracks().forEach(track => track.stop());
        recordingStreamRef.current = null;
        mediaRecorderRef.current = null;
        setIsRecording(false);
        alert('Произошла ошибка во время записи.');
      };

      recorder.onstop = () => {
        const mimeType = recorder.mimeType || 'audio/webm';
        const extension = mimeType.includes('mp4')
          ? 'm4a'
          : mimeType.includes('ogg')
            ? 'ogg'
            : 'webm';

        const audioBlob = new Blob(recordingChunksRef.current, { type: mimeType });

        if (audioBlob.size > MAX_FILE_SIZE) {
          alert('Запись слишком большая. Максимальный размер — 25 МБ.');
        } else if (audioBlob.size > 0) {
          const audioFile = new File(
            [audioBlob],
            `voice-${Date.now()}.${extension}`,
            { type: mimeType }
          );
          setAttachment(audioFile);
        } else {
          alert('Запись получилась пустой. Попробуйте ещё раз.');
        }

        setIsRecording(false);

        if (recordingTimerRef.current) {
          clearInterval(recordingTimerRef.current);
          recordingTimerRef.current = null;
        }

        setRecordingTime(0);
        recordingStreamRef.current?.getTracks().forEach(track => track.stop());
        recordingStreamRef.current = null;
        mediaRecorderRef.current = null;
      };

      recorder.start();
      recordingStartRef.current = Date.now();
      setRecordingTime(0);
      setIsRecording(true);

      recordingTimerRef.current = setInterval(() => {
        setRecordingTime(
          Math.floor((Date.now() - recordingStartRef.current) / 1000)
        );
      }, 1000);
    } catch (error) {
      console.error('Ошибка записи голоса:', error);
      recordingStreamRef.current?.getTracks().forEach(track => track.stop());
      recordingStreamRef.current = null;

      if (recordingTimerRef.current) {
        clearInterval(recordingTimerRef.current);
        recordingTimerRef.current = null;
      }

      setIsRecording(false);
      alert('Не удалось включить микрофон. Проверьте разрешение на его использование.');
    }
  };

  const stopRecording = () => {
    if (
      mediaRecorderRef.current &&
      mediaRecorderRef.current.state === 'recording'
    ) {
      mediaRecorderRef.current.stop();
    }
  };

  const handleSend = async (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();

    if ((!messageText.trim() && !attachment) || !selectedUser) return;
    if (sending || isRecording) return;

    setSending(true);
    let uploadedPath: string | null = null;

    try {
      let attachmentData: ChatAttachment | null = null;

      if (attachment) {
        const safeName = attachment.name
          .normalize('NFKD')
          .replace(/[^a-zA-Z0-9._-]/g, '_')
          .replace(/_+/g, '_');

        const filePath = `${user.id}/${crypto.randomUUID()}-${safeName}`;

        const contentType = isAudioFile(attachment.name)
          ? getAudioMimeType(attachment.name, attachment.type)
          : attachment.type || 'application/octet-stream';

        const { error: uploadError } = await supabase.storage
          .from('synchron-chat')
          .upload(filePath, attachment, {
            cacheControl: '3600',
            upsert: false,
            contentType,
          });

        if (uploadError) throw uploadError;

        uploadedPath = filePath;

        attachmentData = {
          name: attachment.name,
          size: attachment.size,
          type: contentType,
          file_path: filePath,
        };
      }

      const { error: insertError } = await supabase
        .from('chat_messages')
        .insert({
          sender_id: user.id,
          receiver_id: selectedUser,
          text: messageText.trim(),
          read: false,
          attachment: attachmentData,
        });

      if (insertError) throw insertError;

      setMessageText('');
      setAttachment(null);
      shouldAutoScrollRef.current = true;

      await loadMessages();
      await loadUnreadCounts();
    } catch (error) {
      console.error('Ошибка отправки сообщения:', error);

      if (uploadedPath) {
        const { error: removeError } = await supabase.storage
          .from('synchron-chat')
          .remove([uploadedPath]);

        if (removeError) console.error('Не удалось удалить файл:', removeError);
      }

      alert(
        'Ошибка отправки: ' +
        (error instanceof Error ? error.message : JSON.stringify(error))
      );
    } finally {
      setSending(false);
    }
  };

  const handleDeleteMessage = async (msg: ChatMessage) => {
    const confirmed = window.confirm('Удалить это сообщение у обоих участников?');
    if (!confirmed) return;

    try {
      const { error } = await supabase
        .from('chat_messages')
        .delete()
        .eq('id', msg.id)
        .eq('sender_id', user.id);

      if (error) throw error;

      if (msg.attachment?.file_path) {
        const { error: storageError } = await supabase.storage
          .from('synchron-chat')
          .remove([msg.attachment.file_path]);

        if (storageError) console.error('Ошибка удаления вложения:', storageError);
      }

      await loadMessages();
      await loadUnreadCounts();
    } catch (error) {
      console.error('Ошибка удаления сообщения:', error);
      alert(
        'Не удалось удалить сообщение: ' +
        (error instanceof Error ? error.message : JSON.stringify(error))
      );
    }
  };

  const handleDownload = async (file: ChatAttachment) => {
    try {
      const { data, error } = await supabase.storage
        .from('synchron-chat')
        .createSignedUrl(file.file_path, 60);

      if (error || !data?.signedUrl) {
        throw error || new Error('Не удалось получить ссылку');
      }

      const link = document.createElement('a');
      link.href = data.signedUrl;
      link.download = file.name;
      link.target = '_blank';
      link.rel = 'noopener noreferrer';

      document.body.appendChild(link);
      link.click();
      document.body.removeChild(link);
    } catch (error) {
      console.error('Ошибка скачивания файла:', error);
      alert('Не удалось скачать вложение');
    }
  };

  const getRoleName = (role: string) => {
    if (role === 'director') return 'Управляющий';
    if (role === 'admin') return 'Администратор';
    return 'Сотрудник';
  };

  return (
    <div className="chat-dark-scope w-full max-w-6xl mx-auto h-[calc(100dvh-220px)] min-h-0 max-h-[calc(100dvh-220px)] overflow-hidden">
      <style>{`
        :root[data-theme='dark'] .chat-dark-scope {
          background: #111827;
          border-color: #334155;
        }

        :root[data-theme='dark'] .chat-dark-scope .chat-contacts-header,
        :root[data-theme='dark'] .chat-dark-scope .chat-header {
          background: #172033 !important;
          border-color: #334155 !important;
        }

        :root[data-theme='dark'] .chat-dark-scope .chat-messages {
          background: #111827 !important;
        }

        :root[data-theme='dark'] .chat-dark-scope .chat-message-incoming {
          background: #263449 !important;
          color: #f8fafc !important;
          border-color: #3b4b62 !important;
        }

        :root[data-theme='dark'] .chat-dark-scope .chat-message-incoming .bg-gray-50 {
          background: #1e293b !important;
        }

        :root[data-theme='dark'] .chat-dark-scope .chat-message-incoming .text-gray-500 {
          color: #cbd5e1 !important;
        }

        :root[data-theme='dark'] .chat-dark-scope .chat-message-outgoing {
          color: #ffffff !important;
        }

        :root[data-theme='dark'] .chat-dark-scope .chat-composer {
          background: #172033 !important;
          border-color: #334155 !important;
        }

        :root[data-theme='dark'] .chat-dark-scope .chat-message-input {
          background: #263449 !important;
          color: #ffffff !important;
          border-color: #475569 !important;
        }

        :root[data-theme='dark'] .chat-dark-scope .chat-message-input::placeholder {
          color: #cbd5e1 !important;
        }

        :root[data-theme='dark'] .chat-dark-scope .chat-message-input:focus {
          border-color: #38bdf8 !important;
          box-shadow: 0 0 0 2px rgba(56, 189, 248, 0.2);
        }

        :root[data-theme='dark'] .chat-dark-scope .chat-composer button:not([type='submit']) {
          color: #cbd5e1;
        }

        :root[data-theme='dark'] .chat-dark-scope .chat-composer button:not(:disabled):hover {
          background-color: #334155;
          color: #ffffff;
        }

        :root[data-theme='dark'] .chat-dark-scope .chat-messages .text-gray-500 {
          color: #cbd5e1 !important;
        }

        .chat-dark-scope .chat-message-input {
          resize: none;
          line-height: 20px;
          min-height: 40px;
          max-height: 140px;
          overflow-y: hidden;
          overflow-wrap: anywhere;
        }
      `}</style>

      <div className="flex w-full h-full min-h-0 min-w-0 card-light rounded-2xl border border-gray-200 shadow-sm overflow-hidden">

        {/* Список сотрудников */}
        <div
          className={`w-full md:w-80 md:flex-shrink-0 min-w-0 min-h-0 border-r border-gray-200 dark:border-slate-700 flex flex-col overflow-hidden ${
            selectedUser ? 'hidden md:flex' : 'flex'
          }`}
        >
          <div className="chat-contacts-header p-4 border-b border-gray-200 dark:border-slate-700 bg-gray-50/80 dark:bg-slate-800 flex-shrink-0">
            <h3 className="text-gray-800 dark:text-white font-semibold">
              Сотрудники
            </h3>
            <p className="text-gray-600 dark:text-slate-400 text-xs mt-1">
              Выберите сотрудника для чата
            </p>
            <div className="mt-3">
              <SearchBar
                value={contactSearch}
                onChange={setContactSearch}
                placeholder="Поиск сотрудника..."
              />
            </div>
          </div>

          <div className="flex-1 min-h-0 overflow-y-auto overscroll-contain">
            {filteredContacts.length === 0 ? (
              <div className="p-4 text-center text-gray-500 text-sm">
                {contacts.length === 0
                  ? 'Пока нет других сотрудников'
                  : 'Ничего не найдено'}
              </div>
            ) : (
              filteredContacts.map((contact) => {
                const unread = unreadCounts[contact.id] || 0;

                return (
                  <button
                    key={contact.id}
                    onClick={() => {
                      shouldAutoScrollRef.current = true;
                      previousLastMessageIdRef.current = null;

                      setUnreadCounts((prev) => ({
                        ...prev,
                        [contact.id]: 0,
                      }));

                      setSelectedUser(contact.id);
                      setMessageSearch('');
                    }}
                    className={`chat-contact-row w-full flex items-center gap-3 px-4 py-3.5 text-left transition-all duration-200 ${
                      selectedUser === contact.id
                        ? 'chat-contact-selected bg-gradient-to-r from-indigo-50 to-purple-50 dark:from-indigo-950/70 dark:to-purple-950/50 border-l-2 border-indigo-500'
                        : 'chat-contact-unselected hover:bg-gray-50 dark:hover:bg-slate-800/70'
                    }`}
                  >
                    <div className="w-11 h-11 rounded-full bg-gradient-to-br from-indigo-500 via-violet-500 to-purple-600 flex items-center justify-center text-white font-bold text-sm flex-shrink-0 shadow-md shadow-indigo-500/20 ring-2 ring-white dark:ring-slate-700">
                      {getInitials(contact.full_name)}
                    </div>

                    <div className="flex-1 min-w-0">
                      <p className="text-gray-800 dark:text-slate-100 text-sm font-medium truncate">
                        {contact.full_name}
                      </p>
                      <p className="text-gray-500 dark:text-slate-400 text-xs mt-0.5">
                        {getRoleName(contact.role)}
                      </p>
                    </div>

                    {unread > 0 && (
                      <span className="bg-gradient-to-r from-red-500 to-pink-500 text-white text-xs rounded-full min-w-5 h-5 px-1 flex items-center justify-center shadow-sm">
                        {unread > 99 ? '99+' : unread}
                      </span>
                    )}
                  </button>
                );
              })
            )}
          </div>
        </div>

        {/* Область переписки */}
        <div
          className={`flex-1 min-w-0 min-h-0 flex flex-col overflow-hidden ${
            !selectedUser ? 'hidden md:flex' : 'flex'
          }`}
        >
          {!selectedUser ? (
            <div className="flex-1 min-h-0 flex items-center justify-center bg-gray-50/50">
              <div className="text-center px-6">
                <div className="w-20 h-20 rounded-3xl bg-gradient-to-br from-indigo-100 to-purple-100 flex items-center justify-center mx-auto mb-5 shadow-sm">
                  <svg className="w-10 h-10 text-indigo-500" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                    <path
                      strokeLinecap="round"
                      strokeLinejoin="round"
                      strokeWidth={1.5}
                      d="M8 12h.01M12 12h.01M16 12h.01M21 12c0 4.418-4.03 8-9 8a9.863 9.863 0 01-4.255-.949L3 20l1.395-3.72C3.512 15.042 3 13.574 3 12c0-4.418 4.03-8 9-8s9 3.582 9 8z"
                    />
                  </svg>
                </div>
                <p className="text-gray-700 font-medium">Ваши сообщения</p>
                <p className="text-gray-500 text-sm mt-2">
                  Выберите сотрудника, чтобы начать диалог
                </p>
              </div>
            </div>
          ) : (
            <>
              {/* Заголовок переписки */}
              <div className="chat-header p-3 sm:p-4 border-b border-gray-200 dark:border-slate-700 bg-gray-50/80 dark:bg-slate-800 flex flex-col gap-3 flex-shrink-0">
                <div className="flex items-center gap-3 min-w-0">
                  <button
                    onClick={() => setSelectedUser(null)}
                    className="md:hidden w-9 h-9 flex-shrink-0 rounded-xl flex items-center justify-center text-gray-600 dark:text-slate-300 hover:text-indigo-600 dark:hover:text-indigo-300 hover:bg-indigo-50 dark:hover:bg-slate-700 transition"
                    aria-label="Назад к сотрудникам"
                  >
                    <svg className="w-5 h-5" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                      <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M15 19l-7-7 7-7" />
                    </svg>
                  </button>

                  <div className="w-10 h-10 flex-shrink-0 rounded-full bg-gradient-to-br from-indigo-500 via-violet-500 to-purple-600 flex items-center justify-center text-white font-bold text-sm shadow-md shadow-indigo-500/20 ring-2 ring-white dark:ring-slate-700">
                    {getInitials(selectedContact?.full_name)}
                  </div>

                  <div className="min-w-0">
                    <p className="text-gray-800 dark:text-white font-semibold text-sm truncate">
                      {selectedContact?.full_name || 'Сотрудник'}
                    </p>
                    <p className="text-gray-500 dark:text-slate-400 text-xs mt-0.5">
                      {selectedContact
                        ? getRoleName(selectedContact.role)
                        : 'Личный чат'}
                    </p>
                  </div>
                </div>

                <SearchBar
                  value={messageSearch}
                  onChange={setMessageSearch}
                  placeholder="Поиск по сообщениям..."
                />
              </div>

              {/* Сообщения */}
              <div
                ref={messagesContainerRef}
                className="chat-messages flex-1 min-h-0 min-w-0 overflow-y-auto overflow-x-hidden overscroll-contain p-3 sm:p-5 space-y-4 bg-gray-50/50"
                onScroll={(e) => {
                  const element = e.currentTarget;
                  shouldAutoScrollRef.current =
                    element.scrollHeight -
                    element.scrollTop -
                    element.clientHeight < 100;
                }}
              >
                {loading ? (
                  <div className="text-center py-8 text-gray-500 text-sm">
                    Загрузка сообщений...
                  </div>
                ) : filteredMessages.length === 0 ? (
                  <div className="text-center py-8">
                    <p className="text-gray-500 text-sm">
                      {messageSearch.trim()
                        ? 'Сообщения не найдены'
                        : 'Начните диалог'}
                    </p>
                  </div>
                ) : (
                  filteredMessages.map((msg) => {
                    const isMe = msg.sender_id === user.id;

                    return (
                      <div
                        key={msg.id}
                        className={`flex min-w-0 ${
                          isMe ? 'justify-end' : 'justify-start'
                        }`}
                      >
                        <div
                          className={`min-w-0 max-w-[90%] sm:max-w-[70%] rounded-2xl px-3 sm:px-4 py-3 shadow-sm ${
                            isMe
                              ? 'chat-message-outgoing bg-gradient-to-br from-indigo-500 to-purple-600 text-white rounded-br-md'
                              : 'chat-message-incoming bg-white text-gray-800 rounded-bl-md border border-gray-200'
                          }`}
                        >
                          {msg.text && (
                            <p className="text-sm whitespace-pre-wrap break-words leading-relaxed">
                              {msg.text}
                            </p>
                          )}

                          {msg.attachment && (
                            <div
                              className={`mt-2 min-w-0 p-2.5 rounded-xl ${
                                isMe ? 'bg-white/20' : 'bg-gray-50'
                              }`}
                            >
                              <div className="flex min-w-0 items-center gap-2">
                                {!isImageFile(msg.attachment.name) && (
                                  <span className="text-lg flex-shrink-0">
                                    {getFileIcon(msg.attachment.name)}
                                  </span>
                                )}

                                <div className="min-w-0 flex-1">
                                  <p className="text-xs font-medium truncate">
                                    {msg.attachment.name}
                                  </p>
                                  <p className={`text-xs mt-0.5 ${
                                    isMe ? 'text-indigo-100' : 'text-gray-500'
                                  }`}>
                                    {formatFileSize(msg.attachment.size)}
                                  </p>
                                </div>

                                <ChatAttachmentPreview file={msg.attachment} />

                                <button
                                  type="button"
                                  onClick={() => handleDownload(msg.attachment!)}
                                  className="flex-shrink-0 p-1.5 rounded-lg hover:bg-black/5 transition"
                                  title="Скачать файл"
                                >
                                  <svg className="w-5 h-5" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                                    <path
                                      strokeLinecap="round"
                                      strokeLinejoin="round"
                                      strokeWidth={2}
                                      d="M4 16v1a3 3 0 003 3h10a3 3 0 003-3v-1m-4-4l-4 4m0 0l-4-4m4 4V4"
                                    />
                                  </svg>
                                </button>
                              </div>

                              {isAudioFile(msg.attachment.name) && (
                                <AudioAttachment file={msg.attachment} />
                              )}
                            </div>
                          )}

                          <div className="flex items-center justify-between gap-3 mt-2 min-w-0">
                            <p className={`text-[11px] min-w-0 break-words ${
                              isMe ? 'text-indigo-100' : 'text-gray-500'
                            }`}>
                              {formatMSKDateTime(msg.timestamp)}
                              {isMe && msg.read ? ' · Прочитано' : ''}
                            </p>

                            {isMe && (
                              <button
                                type="button"
                                onClick={() => handleDeleteMessage(msg)}
                                className="flex-shrink-0 text-indigo-100 hover:text-red-200 transition p-0.5"
                                title="Удалить сообщение"
                              >
                                <svg className="w-4 h-4" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                                  <path
                                    strokeLinecap="round"
                                    strokeLinejoin="round"
                                    strokeWidth={2}
                                    d="M19 7l-.867 12.142A2 2 0 0116.138 21H7.862a2 2 0 01-1.995-1.858L5 7m5 4v6m4-6v6M9 7V4a1 1 0 011-1h4a1 1 0 011 1v3m-9 0h14"
                                  />
                                </svg>
                              </button>
                            )}
                          </div>
                        </div>
                      </div>
                    );
                  })
                )}
              </div>

              {/* Форма отправки */}
              <form
                onSubmit={handleSend}
                className="chat-composer flex-shrink-0 p-3 sm:p-4 border-t border-gray-200 bg-white"
              >
                {attachment && (
                  <div className="mb-3 p-3 bg-gray-50 border border-gray-200 rounded-xl">
                    <div className="flex items-center gap-2 min-w-0">
                      {!isImageFile(attachment.name) && (
                        <span className="text-lg flex-shrink-0">
                          {getFileIcon(attachment.name)}
                        </span>
                      )}

                      <div className="flex-1 min-w-0">
                        <p className="text-gray-800 text-sm font-medium truncate">
                          {attachment.name}
                        </p>
                        <p className="text-gray-500 text-xs mt-0.5">
                          {formatFileSize(attachment.size)}
                        </p>
                      </div>

                      <button
                        type="button"
                        onClick={() => setAttachment(null)}
                        className="flex-shrink-0 w-8 h-8 rounded-lg flex items-center justify-center text-gray-400 hover:text-red-500 hover:bg-red-50 transition"
                        title="Удалить вложение"
                      >
                        <svg className="w-4 h-4" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                          <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M6 18L18 6M6 6l12 12" />
                        </svg>
                      </button>
                    </div>

                    {attachmentPreviewUrl && (
                      <audio
                        controls
                        playsInline
                        preload="metadata"
                        src={attachmentPreviewUrl}
                        className="w-full mt-3"
                      >
                        Ваш браузер не поддерживает воспроизведение аудио.
                      </audio>
                    )}
                  </div>
                )}

                {isRecording && (
                  <div className="mb-3 flex items-center gap-2 text-red-600 text-sm font-medium bg-red-50 rounded-xl px-3 py-2">
                    <span className="animate-pulse">●</span>
                    Идёт запись: {Math.floor(recordingTime / 60)}:
                    {String(recordingTime % 60).padStart(2, '0')}
                  </div>
                )}

                <div className="flex items-end gap-2 min-w-0">
                  <input
                    ref={fileInputRef}
                    type="file"
                    onChange={handleFileAttach}
                    className="hidden"
                  />

                  <button
                    type="button"
                    disabled={isRecording || sending}
                    onClick={() => fileInputRef.current?.click()}
                    className="w-9 h-10 sm:w-10 sm:h-10 flex-shrink-0 flex items-center justify-center text-gray-500 hover:text-indigo-600 hover:bg-indigo-50 transition rounded-xl disabled:opacity-40"
                    title="Прикрепить файл"
                  >
                    <svg className="w-5 h-5" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                      <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M15.172 7l-6.586 6.586a2 2 0 102.828 2.828l6.414-6.586a4 4 0 00-5.656-5.656l-6.415 6.585a6 6 0 108.486 8.486L20.5 13" />
                    </svg>
                  </button>

                  <button
                    type="button"
                    disabled={sending || (!isRecording && !!attachment)}
                    onClick={isRecording ? stopRecording : startRecording}
                    className={`w-9 h-10 sm:w-10 sm:h-10 flex-shrink-0 flex items-center justify-center transition rounded-xl ${
                      isRecording
                        ? 'text-red-600 bg-red-50'
                        : 'text-gray-500 hover:text-indigo-600 hover:bg-indigo-50'
                    } disabled:opacity-40`}
                    title={isRecording ? 'Остановить запись' : 'Записать голосовое сообщение'}
                  >
                    <svg className="w-5 h-5" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                      <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M12 2a3 3 0 00-3 3v6a3 3 0 006 0V5a3 3 0 00-3-3zM19 10v1a7 7 0 01-14 0v-1m7 8v4m-4 0h8" />
                    </svg>
                  </button>

                  <textarea
                    ref={messageInputRef}
                    value={messageText}
                    onChange={(e) => setMessageText(e.target.value)}
                    rows={1}
                    className="chat-message-input flex-1 min-w-0 w-0 min-h-[40px] max-h-[140px] px-3 sm:px-4 py-2.5 bg-gray-50 border border-gray-200 rounded-xl text-gray-800 text-sm placeholder-gray-400 focus:outline-none focus:ring-2 focus:ring-indigo-400 focus:border-indigo-300 transition resize-none leading-5"
                    placeholder="Введите сообщение..."
                    disabled={isRecording}
                  />

                  <button
                    type="submit"
                    disabled={
                      sending ||
                      isRecording ||
                      (!messageText.trim() && !attachment)
                    }
                    className="w-10 h-10 sm:w-11 sm:h-11 flex-shrink-0 flex items-center justify-center bg-gradient-to-br from-indigo-500 to-purple-600 text-white rounded-xl hover:from-indigo-600 hover:to-purple-700 transition shadow-sm disabled:opacity-40 disabled:cursor-not-allowed"
                    title="Отправить сообщение"
                  >
                    {sending ? (
                      <span className="text-sm">...</span>
                    ) : (
                      <svg className="w-5 h-5" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                        <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M12 19l9 2-9-18-9 18 9-2zm0 0v-8" />
                      </svg>
                    )}
                  </button>
                </div>
              </form>
            </>
          )}
        </div>
      </div>
    </div>
  );
}