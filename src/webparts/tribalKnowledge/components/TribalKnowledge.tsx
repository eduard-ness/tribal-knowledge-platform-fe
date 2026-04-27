import * as React from 'react';
import { useEffect, useRef, useState } from 'react';
import styles from './TribalKnowledge.module.scss';
import { ITribalKnowledgeProps } from './ITribalKnowledgeProps';

const API_BASE_URL = 'https://tribal-knowledge-platform-be.onrender.com';

export type TabKey = 'mgr' | 'vp';

type SourceCard = {
  id: string;
  icon: string;
  name: string;
  description: string;
  selected: boolean;
};

type IngestStatus = 'done' | 'processing' | 'queued';

type IngestItem = {
  id: string;
  icon: string;
  name: string;
  status: IngestStatus;
  progress: number;
  detail: string;
};

type ChatMessage = {
  id: string;
  who: 'ai' | 'user';
  html: string;
};

const AI_REPLIES: string[] = [
  "Based on the knowledge graph, <strong>IntellectIQ</strong> has 3 active epics this sprint. Main risk: a third-party API dependency that hasn't been load-tested. Team: 8 engineers + 2 UX designers.",
  'I found <strong>47 documents</strong> related to that topic across 3 projects. The most recent decision was March 12 — team chose microservices over monolith for scaling. Full decision log available.',
  "<strong>Sustenance</strong> is at Week 11, status Green. Key stakeholder: Natan Morar. Next steering committee: Monday. I can generate the deck now if you'd like.",
  'The graph shows 3 related decisions linked to that risk, made between Feb–April. Two were resolved, one is still open. Owners: Diana (UX) and Vadim (Engineering).',
];

const TribalKnowledgePlatform: React.FC<ITribalKnowledgeProps> = ({ userDisplayName }) => {
  const [activeTab, setActiveTab] = useState<TabKey>('mgr');
  const [sourceCards, setSourceCards] = useState<SourceCard[]>([
    {
      id: 'local',
      icon: '💻',
      name: 'Local files',
      description: 'Bulk upload folders from your laptop — docs, PDFs, slides, spreadsheets',
      selected: true,
    },
    {
      id: 'sharepoint',
      icon: '📁',
      name: 'SharePoint',
      description: 'Sync from company SharePoint space automatically',
      selected: true,
    },
    {
      id: 'urls',
      icon: '🌐',
      name: 'Public URLs',
      description: 'Paste client website links — platform crawls and indexes them',
      selected: false,
    },
  ]);
  const [urlInputs, setUrlInputs] = useState<string[]>(['']);
  const [ingestItems, setIngestItems] = useState<IngestItem[]>([]);
  const [messages, setMessages] = useState<ChatMessage[]>([
    {
      id: 'welcome',
      who: 'ai',
      html: 'Hello! I have access to <strong>2,847 documents</strong> across 14 active projects via the knowledge graph. Ask me anything about any project.',
    },
  ]);
  const [chatInput, setChatInput] = useState<string>('');
  const [selectedProjectChip, setSelectedProjectChip] = useState<string>('All projects');
  const [replyIndex, setReplyIndex] = useState<number>(0);

  const [pptProject, setPptProject] = useState<string>('IntellectIQ');
  const [pptAudience, setPptAudience] = useState<string>('Q3 Leadership Review');
  const [pptName, setPptName] = useState<string>('');
  const [pptVisible, setPptVisible] = useState<boolean>(false);

  const [isDragOver, setIsDragOver] = useState<boolean>(false);
  const [selectedFiles, setSelectedFiles] = useState<File[]>([]);

  const fileInputRef = useRef<HTMLInputElement | null>(null);

  const initials = getInitials(userDisplayName ?? 'AN');

  const toggleSource = (id: string): void => {
    setSourceCards((current) =>
      current.map((card) => (card.id === id ? { ...card, selected: !card.selected } : card)),
    );
  };

  const updateUrlAt = (index: number, value: string): void => {
    setUrlInputs((current) => current.map((url, i) => (i === index ? value : url)));
  };

  const addUrl = (): void => {
    setUrlInputs((current) => [...current, '']);
  };

  const removeUrl = (index: number): void => {
    setUrlInputs((current) =>
      current.length === 1 ? [''] : current.filter((_, i) => i !== index),
    );
  };

  const handleFilesSelected = (files: FileList | null): void => {
    if (!files || files.length === 0) {
      return;
    }

    const incomingFiles = Array.from(files);

    setSelectedFiles((current) => {
      const existingKeys = new Set(
        current.map((file) => `${file.name}-${file.size}-${file.lastModified}`),
      );

      const newFiles = incomingFiles.filter(
        (file) => !existingKeys.has(`${file.name}-${file.size}-${file.lastModified}`),
      );

      return [...current, ...newFiles];
    });
  };

  const openFilePicker = (): void => {
    fileInputRef.current?.click();
  };

  const onFileInputChange = (event: React.ChangeEvent<HTMLInputElement>): void => {
    handleFilesSelected(event.target.files);
    event.target.value = '';
  };

  const onDropZoneDragOver = (event: React.DragEvent<HTMLDivElement>): void => {
    event.preventDefault();
    setIsDragOver(true);
  };

  const onDropZoneDragLeave = (event: React.DragEvent<HTMLDivElement>): void => {
    event.preventDefault();
    setIsDragOver(false);
  };

  const onDropZoneDrop = (event: React.DragEvent<HTMLDivElement>): void => {
    event.preventDefault();
    setIsDragOver(false);
    handleFilesSelected(event.dataTransfer.files);
  };

  const removeSelectedFile = (indexToRemove: number): void => {
    setSelectedFiles((current) => current.filter((_, index) => index !== indexToRemove));
  };

  const clearSelectedFiles = (): void => {
    setSelectedFiles([]);
  };

  const startIngest = async (): Promise<void> => {
    try {
      const formData = new FormData();

      selectedFiles.forEach((file) => {
        formData.append('files', file);
      });

      urlInputs
        .map((url) => url.trim())
        .filter(Boolean)
        .forEach((url) => {
          formData.append('urls', url);
        });

      sourceCards
        .filter((source) => source.selected)
        .forEach((source) => {
          formData.append('sources', source.id);
        });

      const response = await fetch(`${API_BASE_URL}/ingest/start`, {
        method: 'POST',
        body: formData,
      });

      if (!response.ok) {
        throw new Error('Failed to start ingestion');
      }

      const job = await response.json();

      setIngestItems([
        {
          id: job.id,
          icon: '📁',
          name: `${job.files?.length ?? 0} item(s) queued`,
          status: job.status,
          progress: job.progress,
          detail: 'Queued for ingestion',
        },
      ]);

      const interval = window.setInterval(async () => {
        const statusResponse = await fetch(`${API_BASE_URL}/ingest/${job.id}`);

        if (!statusResponse.ok) {
          window.clearInterval(interval);
          return;
        }

        const status = await statusResponse.json();

        setIngestItems([
          {
            id: status.id,
            icon: '📁',
            name: `${status.files?.length ?? 0} item(s) being ingested`,
            status: status.status,
            progress: status.progress,
            detail:
              status.status === 'done'
                ? 'Indexed · entities extracted · graph updated'
                : 'Processing local files, SharePoint content and URLs…',
          },
        ]);

        if (status.status === 'done') {
          window.clearInterval(interval);
        }
      }, 1000);
    } catch (error) {
      console.error('Failed to start ingestion', error);
    }
  };

  const isDisabled =
    selectedFiles.length === 0 &&
    urlInputs.every((u) => !u.trim()) &&
    !sourceCards.some((s) => s.id === 'sharepoint' && s.selected);

  useEffect(() => {
    if (!ingestItems.some((item) => item.status === 'processing')) {
      return undefined;
    }

    const interval = window.setInterval(() => {
      setIngestItems((current) =>
        current
          .map((item, index) => {
            if (item.status !== 'processing') {
              return item;
            }

            const next = Math.min(item.progress + 6, 100);

            if (next >= 100) {
              const updated = {
                ...item,
                progress: 100,
                status: 'done' as IngestStatus,
                detail: 'Indexed · entities extracted · graph updated',
              };

              const queueIndex = current.findIndex((x, i) => i !== index && x.status === 'queued');
              if (queueIndex >= 0) {
                return updated;
              }

              return updated;
            }

            return {
              ...item,
              progress: next,
            };
          })
          .map((item, _, array) => {
            const hasProcessing = array.some((x) => x.status === 'processing');
            if (!hasProcessing) {
              const nextQueuedIndex = array.findIndex((x) => x.status === 'queued');
              if (nextQueuedIndex >= 0 && array[nextQueuedIndex].id === item.id) {
                return {
                  ...item,
                  status: 'processing' as IngestStatus,
                  progress: 10,
                  detail: 'Uploading and extracting content…',
                };
              }
            }
            return item;
          }),
      );
    }, 180);

    return () => window.clearInterval(interval);
  }, [ingestItems]);

  const sendMessage = (): void => {
    const trimmed = chatInput.trim();
    if (!trimmed) {
      return;
    }

    const nextUserMessage: ChatMessage = {
      id: `user-${Date.now()}`,
      who: 'user',
      html: escapeHtml(trimmed),
    };

    setMessages((current) => [...current, nextUserMessage]);
    setChatInput('');

    window.setTimeout(() => {
      const nextReply = AI_REPLIES[replyIndex % AI_REPLIES.length];
      setMessages((current) => [
        ...current,
        {
          id: `ai-${Date.now()}`,
          who: 'ai',
          html: nextReply,
        },
      ]);
      setReplyIndex((current) => current + 1);
    }, 900);
  };

  const onChatKeyDown = (event: React.KeyboardEvent<HTMLTextAreaElement>): void => {
    if (event.key === 'Enter' && !event.shiftKey) {
      event.preventDefault();
      sendMessage();
    }
  };

  const generatePpt = (): void => {
    setPptVisible(false);
    window.setTimeout(() => {
      setPptName(`${slugify(pptProject)}_${slugify(pptAudience)}.pptx`);
      setPptVisible(true);
    }, 900);
  };

  return (
    <div className={styles.tkpRoot}>
      <section className={styles.wp}>
        <div className={styles.wpHdr}>
          <div className={styles.wpHdrIcon}>
            <svg width="18" height="18" viewBox="0 0 18 18" fill="none" aria-hidden="true">
              <circle cx="9" cy="9" r="7" stroke="white" strokeWidth="1.4" />
              <circle cx="9" cy="9" r="3" fill="white" opacity=".5" />
              <line x1="9" y1="2" x2="9" y2="6" stroke="white" strokeWidth="1.2" />
              <line x1="9" y1="12" x2="9" y2="16" stroke="white" strokeWidth="1.2" />
              <line x1="2" y1="9" x2="6" y2="9" stroke="white" strokeWidth="1.2" />
              <line x1="12" y1="9" x2="16" y2="9" stroke="white" strokeWidth="1.2" />
            </svg>
          </div>
          <div>
            <div className={styles.wpHdrTitle}>Tribal Knowledge Platform</div>
            <div className={styles.wpHdrSub}>
              Ingest · Graph DB · Context Engineering · MCP Retrieval
            </div>
          </div>
          <div className={styles.wpBadge}>● Live</div>
        </div>

        <div className={styles.wpTabs}>
          <button
            type="button"
            className={[styles.wpTab, styles.tMgr, activeTab === 'mgr' ? styles.act : '']
              .filter(Boolean)
              .join(' ')}
            onClick={() => setActiveTab('mgr')}
          >
            📤 Manager — upload
          </button>
          <button
            type="button"
            className={[styles.wpTab, styles.tVp, activeTab === 'vp' ? styles.act : '']
              .filter(Boolean)
              .join(' ')}
            onClick={() => setActiveTab('vp')}
          >
            💬 Senior VP — query
          </button>
        </div>

        {activeTab === 'mgr' && (
          <div className={[styles.wpPanel, styles.vis].join(' ')}>
            <div className={styles.callout}>
              Upload all your project knowledge in one shot — local files, SharePoint docs, and
              public client URLs. The platform handles ingestion, graph indexing, and context
              engineering automatically.
            </div>

            <div className={styles.secLbl}>Step 1 — Choose sources</div>
            <div className={styles.srcGrid}>
              {sourceCards.map((card) => (
                <button
                  key={card.id}
                  type="button"
                  className={[styles.srcCard, card.selected ? styles.sel : '']
                    .filter(Boolean)
                    .join(' ')}
                  onClick={() => toggleSource(card.id)}
                >
                  <div className={styles.srcIcon}>{card.icon}</div>
                  <div className={styles.srcName}>{card.name}</div>
                  <div className={styles.srcDesc}>{card.description}</div>
                </button>
              ))}
            </div>

            <div className={styles.secLbl}>Step 2 — Upload files</div>
            <div
              className={[styles.dropzone, isDragOver ? styles.over : ''].filter(Boolean).join(' ')}
              role="button"
              tabIndex={0}
              onClick={openFilePicker}
              onDragOver={onDropZoneDragOver}
              onDragLeave={onDropZoneDragLeave}
              onDrop={onDropZoneDrop}
              onKeyDown={(event) => {
                if (event.key === 'Enter' || event.key === ' ') {
                  event.preventDefault();
                  openFilePicker();
                }
              }}
            >
              <input
                ref={fileInputRef}
                type="file"
                multiple
                className={styles.hiddenInput}
                onChange={onFileInputChange}
              />

              <div className={styles.dzIcon}>📂</div>
              <div className={styles.dzTitle}>Drag &amp; drop folders or files here</div>
              <div className={styles.dzSub}>
                or browse to upload · Any file type · No size limit
              </div>

              {selectedFiles.length > 0 && (
                <div className={styles.fileSummary}>
                  {selectedFiles.length} file{selectedFiles.length > 1 ? 's' : ''} selected
                </div>
              )}
            </div>

            {selectedFiles.length > 0 && (
              <div className={styles.selectedFilesWrap}>
                <div className={styles.selectedFilesHeader}>
                  <span>Selected files</span>
                  <button
                    type="button"
                    className={[styles.btn, styles.btnS, styles.btnSm].join(' ')}
                    onClick={clearSelectedFiles}
                  >
                    Clear all
                  </button>
                </div>

                {selectedFiles.map((file, index) => (
                  <div
                    key={`${file.name}-${file.size}-${file.lastModified}-${index}`}
                    className={styles.selectedFileItem}
                  >
                    <span className={styles.selectedFileIcon}>{getFileIcon(file.name)}</span>

                    <div className={styles.selectedFileMeta}>
                      <div className={styles.selectedFileName}>{file.name}</div>
                      <div className={styles.selectedFileSize}>{formatFileSize(file.size)}</div>
                    </div>

                    <button
                      type="button"
                      className={[styles.btn, styles.btnS, styles.btnSm].join(' ')}
                      onClick={() => removeSelectedFile(index)}
                    >
                      Remove
                    </button>
                  </div>
                ))}
              </div>
            )}
            <div className={styles.secLbl}>Step 3 — Add public URLs (optional)</div>
            <div>
              {urlInputs.map((url, index) => (
                <div className={styles.urlRow} key={`url-${index}`}>
                  <input
                    className={styles.inp}
                    type="url"
                    value={url}
                    placeholder="https://client-website.com"
                    onChange={(e) => updateUrlAt(index, e.target.value)}
                  />
                  {index === urlInputs.length - 1 ? (
                    <button
                      type="button"
                      className={[styles.btn, styles.btnS, styles.btnSm].join(' ')}
                      onClick={addUrl}
                    >
                      + Add
                    </button>
                  ) : (
                    <button
                      type="button"
                      className={[styles.btn, styles.btnS, styles.btnSm].join(' ')}
                      onClick={() => removeUrl(index)}
                    >
                      Remove
                    </button>
                  )}
                </div>
              ))}
            </div>

            <div className={styles.divider} />
            <div className={styles.actionRow}>
              <button
                type="button"
                className={[styles.btn, styles.btnP].join(' ')}
                onClick={startIngest}
                disabled={isDisabled}
              >
                Start ingestion
              </button>
            </div>

            {ingestItems.length > 0 && (
              <div className={styles.ingestWrap}>
                <div className={styles.divider} />
                <div className={styles.secLbl}>Ingestion progress</div>
                <div>
                  {ingestItems.map((item) => (
                    <div className={styles.ingestItem} key={item.id}>
                      <div className={styles.ingestIcon}>{item.icon}</div>
                      <div className={styles.ingestMain}>
                        <div className={styles.ingestName}>{item.name}</div>
                        <div className={styles.progBar}>
                          <div className={styles.progFill} style={{ width: `${item.progress}%` }} />
                        </div>
                        <div className={styles.ingestDetail}>{item.detail}</div>
                      </div>
                      <span
                        className={[styles.badge, styles[statusBadgeClass(item.status)]].join(' ')}
                      >
                        {item.status}
                      </span>
                    </div>
                  ))}
                </div>
              </div>
            )}
          </div>
        )}

        {activeTab === 'vp' && (
          <div className={[styles.wpPanel, styles.vis].join(' ')}>
            <div className={styles.callout}>
              Query any project in plain English. The AI searches the full knowledge graph — built
              from all indexed docs — and surfaces decisions, risks, team info, and context
              instantly.
            </div>

            <div className={styles.secLbl}>Filter by project</div>
            <div className={styles.chips}>
              {['All projects', 'IntellectIQ', 'Sustenance', 'Project Alpha', 'Project Beta'].map(
                (chip) => (
                  <button
                    key={chip}
                    type="button"
                    className={[styles.chip, selectedProjectChip === chip ? styles.act : '']
                      .filter(Boolean)
                      .join(' ')}
                    onClick={() => setSelectedProjectChip(chip)}
                  >
                    {chip}
                  </button>
                ),
              )}
            </div>

            <div className={styles.chatArea}>
              {messages.map((message) => (
                <div
                  className={[styles.msg, message.who === 'user' ? styles.user : '']
                    .filter(Boolean)
                    .join(' ')}
                  key={message.id}
                >
                  <div
                    className={[
                      styles.msgAv,
                      message.who === 'ai' ? styles.avAi : styles.avUsr,
                    ].join(' ')}
                  >
                    {message.who === 'ai' ? 'TK' : initials}
                  </div>
                  <div>
                    <div
                      className={[
                        styles.msgBbl,
                        message.who === 'ai' ? styles.bblAi : styles.bblUsr,
                      ].join(' ')}
                      dangerouslySetInnerHTML={{ __html: message.html }}
                    />
                    <div className={styles.msgMeta}>
                      {message.who === 'ai' ? 'Tribal Knowledge AI' : 'You'} · just now
                    </div>
                  </div>
                </div>
              ))}
            </div>

            <div className={styles.chatRow}>
              <textarea
                className={styles.chatInp}
                rows={1}
                value={chatInput}
                placeholder="Ask about any project... e.g. 'What are the risks on IntellectIQ?'"
                onChange={(e) => setChatInput(e.target.value)}
                onKeyDown={onChatKeyDown}
              />
              <button
                type="button"
                className={[styles.btn, styles.btnP].join(' ')}
                onClick={sendMessage}
              >
                Send
              </button>
            </div>

            <div className={styles.divider} />
            <div className={styles.secLbl}>Generate a presentation</div>
            <div className={styles.pptForm}>
              <div>
                <label className={styles.fieldLbl}>Project</label>
                <select
                  className={styles.selInput}
                  value={pptProject}
                  onChange={(e) => setPptProject(e.target.value)}
                >
                  <option>IntellectIQ</option>
                  <option>Sustenance</option>
                  <option>Project Alpha</option>
                  <option>Project Beta</option>
                </select>
              </div>
              <div>
                <label className={styles.fieldLbl}>Conference / audience</label>
                <select
                  className={styles.selInput}
                  value={pptAudience}
                  onChange={(e) => setPptAudience(e.target.value)}
                >
                  <option>Q3 Leadership Review</option>
                  <option>Client Steering Committee</option>
                  <option>Board presentation</option>
                  <option>All-hands</option>
                </select>
              </div>
              <div className={styles.pptAction}>
                <button
                  type="button"
                  className={[styles.btn, styles.btnP].join(' ')}
                  onClick={generatePpt}
                >
                  Generate PPT
                </button>
              </div>
            </div>

            <div
              className={[styles.pptRes, pptVisible ? styles.vis : ''].filter(Boolean).join(' ')}
            >
              <div className={styles.pptIcon}>📊</div>
              <div className={styles.pptBody}>
                <div className={styles.pptName}>{pptName}</div>
                <div className={styles.pptSub}>
                  12 slides · AI-structured · sourced from 143 documents
                </div>
              </div>
              <button type="button" className={[styles.btn, styles.btnP, styles.btnSm].join(' ')}>
                Download
              </button>
            </div>
          </div>
        )}
      </section>
    </div>
  );
};

function statusBadgeClass(status: IngestStatus): 'bDone' | 'bProc' | 'bQue' {
  switch (status) {
    case 'done':
      return 'bDone';
    case 'processing':
      return 'bProc';
    default:
      return 'bQue';
  }
}

function slugify(value: string): string {
  return value.replace(/[^A-Za-z0-9]+/g, '_').replace(/^_+|_+$/g, '');
}

function escapeHtml(input: string): string {
  return input
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

function getInitials(name: string): string {
  const parts = name.trim().split(/\s+/).filter(Boolean);
  if (parts.length === 0) {
    return 'AN';
  }
  if (parts.length === 1) {
    return parts[0].slice(0, 2).toUpperCase();
  }
  return `${parts[0][0]}${parts[1][0]}`.toUpperCase();
}

function getFileIcon(fileName: string): string {
  const lower = fileName.toLowerCase();

  if (lower.endsWith('.ppt') || lower.endsWith('.pptx')) {
    return '📊';
  }

  if (lower.endsWith('.doc') || lower.endsWith('.docx')) {
    return '📝';
  }

  if (lower.endsWith('.xls') || lower.endsWith('.xlsx') || lower.endsWith('.csv')) {
    return '📈';
  }

  if (lower.endsWith('.pdf')) {
    return '📄';
  }

  if (lower.endsWith('.zip')) {
    return '🗜️';
  }

  return '📁';
}

function formatFileSize(bytes: number): string {
  if (bytes === 0) {
    return '0 B';
  }

  const units = ['B', 'KB', 'MB', 'GB'];
  const index = Math.floor(Math.log(bytes) / Math.log(1024));
  const size = bytes / Math.pow(1024, index);

  return `${size.toFixed(index === 0 ? 0 : 1)} ${units[index]}`;
}

export default TribalKnowledgePlatform;
