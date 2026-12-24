import React, { useEffect, useId, useState } from "react";
import {
  Play,
  Pause,
  Plus,
  Trash2,
  FolderOpen,
  Download,
  ArrowDown,
} from "../Common/FluentIcons";
import { useSystem } from "../../context/SystemContext";
import { useWindow } from "../../context/WindowContext";
import { osConfirm } from "../../dialogs";
import { userPath } from "../../osUser";
import {
  createDownload,
  DEFAULT_DOWNLOADS,
  FDM_STORAGE_KEY,
  parseDownload,
  parseDownloadUrl,
  pauseDownload,
  resumeDownload,
  tickDownload,
  type DownloadItem,
  type DownloadStatus,
} from "./fdmDownloads";
import {
  emptyHistory,
  formatSize,
  formatSpeed,
  graphPoints,
  percentOf,
  pushSample,
  readList,
  remainingTime,
  writeList,
} from "./transfers";
import "./fdm.css";

type Filter = "all" | DownloadStatus;

const FILTERS: { id: Filter; label: string }[] = [
  { id: "all", label: "Tümü" },
  { id: "downloading", label: "İndiriliyor" },
  { id: "completed", label: "Tamamlandı" },
  { id: "paused", label: "Duraklatıldı" },
];

const formatDate = (time: number) =>
  new Date(time).toLocaleString("tr-TR", { dateStyle: "short", timeStyle: "short" });

const totalSpeedOf = (items: DownloadItem[]) =>
  items.reduce((sum, item) => sum + item.speed, 0);

/** Smallest top of the graph scale: 5 MB/s */
const MIN_GRAPH_SPEED = 5 * 1024;

export const FreeDownloadManagerApp: React.FC = () => {
  const { isOnline } = useSystem();
  const { openApp } = useWindow();
  const [{ downloads, history }, setState] = useState(() => ({
    downloads: readList(FDM_STORAGE_KEY, parseDownload, DEFAULT_DOWNLOADS),
    history: emptyHistory(),
  }));
  const [filter, setFilter] = useState<Filter>("all");
  const [isAdding, setIsAdding] = useState(false);
  const [newUrl, setNewUrl] = useState("");
  const [urlError, setUrlError] = useState(false);
  const titleId = useId();
  const errorId = useId();

  const updateDownloads = (update: (items: DownloadItem[]) => DownloadItem[]) =>
    setState((prev) => ({ ...prev, downloads: update(prev.downloads) }));

  useEffect(() => {
    writeList(FDM_STORAGE_KEY, downloads);
  }, [downloads]);

  // One second of transfer; without a network everything just waits.
  useEffect(() => {
    const interval = window.setInterval(() => {
      setState((prev) => {
        const speed = isOnline ? totalSpeedOf(prev.downloads) : 0;
        if (speed === 0 && prev.history.every((sample) => sample === 0)) return prev;
        return {
          downloads: isOnline
            ? prev.downloads.map((item) => tickDownload(item, Math.random() - 0.5))
            : prev.downloads,
          history: pushSample(prev.history, speed),
        };
      });
    }, 1000);
    return () => window.clearInterval(interval);
  }, [isOnline]);

  const closeAddForm = () => {
    setIsAdding(false);
    setNewUrl("");
    setUrlError(false);
  };

  const handleAdd = (e: React.FormEvent) => {
    e.preventDefault();
    const url = parseDownloadUrl(newUrl);
    if (!url) {
      setUrlError(true);
      return;
    }
    const item = createDownload(url, Date.now());
    updateDownloads((items) => [item, ...items]);
    closeAddForm();
  };

  const handleToggle = (id: string) =>
    updateDownloads((items) =>
      items.map((item) => {
        if (item.id !== id) return item;
        return item.status === "paused" ? resumeDownload(item) : pauseDownload(item);
      }),
    );

  const handleDelete = async (item: DownloadItem) => {
    const confirmed = await osConfirm({
      title: "İndirme silinsin mi?",
      body: `"${item.name}" indirme listesinden kaldırılacak.`,
      confirmLabel: "Sil",
    });
    if (confirmed) {
      updateDownloads((items) => items.filter((other) => other.id !== item.id));
    }
  };

  const countOf = (id: Filter) =>
    id === "all" ? downloads.length : downloads.filter((d) => d.status === id).length;
  const visible =
    filter === "all" ? downloads : downloads.filter((d) => d.status === filter);
  const activeCount = countOf("downloading");
  const totalSpeed = isOnline ? totalSpeedOf(downloads) : 0;

  const renderStatus = (item: DownloadItem) => {
    if (item.status === "completed") {
      return <span className="fdm-status completed">Tamamlandı</span>;
    }
    if (item.status === "paused") {
      return <span className="fdm-status paused">Duraklatıldı</span>;
    }
    if (!isOnline) return <span className="fdm-status paused">Bağlantı bekleniyor</span>;
    return <span className="fdm-status downloading">{formatSpeed(item.speed)}</span>;
  };

  return (
    <div className="fdm-container">
      <div className="fdm-app" inert={isAdding}>
        <div className="fdm-toolbar">
          <button
            type="button"
            className="fdm-tool-btn btn-add"
            onClick={() => setIsAdding(true)}
          >
            <Plus size={16} />
            <span>Yeni İndirme</span>
          </button>
          <div className="fdm-tool-separator" />
          <button
            type="button"
            className="fdm-tool-btn"
            disabled={countOf("paused") === 0}
            onClick={() => updateDownloads((items) => items.map(resumeDownload))}
          >
            <Play size={14} />
            <span>Tümünü Başlat</span>
          </button>
          <button
            type="button"
            className="fdm-tool-btn"
            disabled={activeCount === 0}
            onClick={() => updateDownloads((items) => items.map(pauseDownload))}
          >
            <Pause size={14} />
            <span>Tümünü Duraklat</span>
          </button>
        </div>

        <div className="fdm-main">
          <div className="fdm-sidebar" role="group" aria-label="İndirme filtreleri">
            {FILTERS.map(({ id, label }) => (
              <button
                key={id}
                type="button"
                className={`fdm-sidebar-item ${filter === id ? "active" : ""}`}
                aria-pressed={filter === id}
                onClick={() => setFilter(id)}
              >
                <span>{label}</span>
                <span className="fdm-badge">{countOf(id)}</span>
              </button>
            ))}
          </div>

          <div className="fdm-content">
            <div className="fdm-list-header" aria-hidden="true">
              <span>Dosya Adı</span>
              <span>Boyut</span>
              <span>İlerleme</span>
              <span>Hız / Durum</span>
              <span>İşlemler</span>
            </div>

            <div className="fdm-list">
              {visible.length === 0 ? (
                <div className="fdm-empty" role="status">
                  <Download size={48} />
                  <span>Burada indirme yok</span>
                </div>
              ) : (
                visible.map((item) => {
                  const percent = percentOf(item.downloadedBytes, item.totalBytes);
                  return (
                    <div key={item.id} className="fdm-item">
                      <div className="fdm-name-col">
                        <span className="fdm-file-title" title={item.name}>
                          {item.name}
                        </span>
                        <span className="fdm-file-url" title={item.url}>
                          {item.url}
                        </span>
                      </div>
                      <div className="fdm-size-col">{formatSize(item.totalBytes)}</div>
                      <div className="fdm-progress-col">
                        <div
                          className="fdm-progress"
                          role="progressbar"
                          aria-label={`${item.name} ilerlemesi`}
                          aria-valuenow={percent}
                        >
                          <div className="fdm-progress-fill" style={{ width: `${percent}%` }} />
                        </div>
                        <span className="fdm-progress-percent">%{percent}</span>
                      </div>
                      <div className="fdm-status-col">
                        {renderStatus(item)}
                        <span className="fdm-status-detail">
                          {item.status === "downloading" && isOnline
                            ? `Kalan: ${remainingTime(item.downloadedBytes, item.totalBytes, item.speed)}`
                            : formatDate(item.addedAt)}
                        </span>
                      </div>
                      <div className="fdm-actions-col">
                        {item.status !== "completed" && (
                          <button
                            type="button"
                            className="fdm-icon-btn"
                            onClick={() => handleToggle(item.id)}
                            title={item.status === "downloading" ? "Duraklat" : "Devam et"}
                            aria-label={`${item.name}: ${
                              item.status === "downloading" ? "duraklat" : "devam et"
                            }`}
                          >
                            {item.status === "downloading" ? (
                              <Pause size={16} />
                            ) : (
                              <Play size={16} />
                            )}
                          </button>
                        )}
                        <button
                          type="button"
                          className="fdm-icon-btn"
                          onClick={() =>
                            openApp("explorer", { initialPath: userPath("Downloads") })
                          }
                          title="İndirilenler klasörünü aç"
                          aria-label="İndirilenler klasörünü aç"
                        >
                          <FolderOpen size={16} />
                        </button>
                        <button
                          type="button"
                          className="fdm-icon-btn danger"
                          onClick={() => void handleDelete(item)}
                          title="Sil"
                          aria-label={`${item.name}: sil`}
                        >
                          <Trash2 size={16} />
                        </button>
                      </div>
                    </div>
                  );
                })
              )}
            </div>

            <div className="fdm-footer">
              <div className="fdm-footer-stats">
                <span className="fdm-footer-label">
                  <ArrowDown size={14} />
                  Toplam indirme hızı
                </span>
                <strong className="fdm-total-speed">{formatSpeed(totalSpeed)}</strong>
                <span className="fdm-footer-note">
                  {isOnline
                    ? `${activeCount} etkin indirme`
                    : "İnternet bağlantısı yok"}
                </span>
              </div>
              <svg
                className="fdm-chart"
                viewBox="0 0 100 100"
                preserveAspectRatio="none"
                role="img"
                aria-label="Son bir dakikanın indirme hızı grafiği"
              >
                {[25, 50, 75].map((y) => (
                  <line key={y} className="fdm-chart-grid" x1="0" x2="100" y1={y} y2={y} />
                ))}
                <polyline
                  className="fdm-chart-line"
                  points={graphPoints(history, Math.max(...history, MIN_GRAPH_SPEED))}
                />
              </svg>
            </div>
          </div>
        </div>
      </div>

      {isAdding && (
        <div
          className="fdm-modal-overlay"
          onKeyDown={(e) => {
            if (e.key !== "Escape") return;
            e.stopPropagation();
            closeAddForm();
          }}
        >
          <form
            className="fdm-modal"
            role="dialog"
            aria-modal="true"
            aria-labelledby={titleId}
            onSubmit={handleAdd}
            noValidate
          >
            <h3 id={titleId} className="fdm-modal-title">
              Yeni İndirme
            </h3>
            <label className="fdm-field">
              <span>İndirmek istediğiniz dosyanın bağlantısını girin:</span>
              <input
                type="url"
                className="fdm-input"
                placeholder="https://ornek.com/dosya.zip"
                value={newUrl}
                onChange={(e) => {
                  setNewUrl(e.target.value);
                  setUrlError(false);
                }}
                aria-invalid={urlError}
                aria-describedby={urlError ? errorId : undefined}
                spellCheck={false}
                autoFocus
              />
            </label>
            {urlError && (
              <p id={errorId} className="fdm-field-error" role="alert">
                Geçerli bir http, https veya ftp bağlantısı girin.
              </p>
            )}
            <div className="fdm-modal-buttons">
              <button type="button" className="fdm-btn" onClick={closeAddForm}>
                İptal
              </button>
              <button type="submit" className="fdm-btn btn-submit">
                İndir
              </button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
};
export default FreeDownloadManagerApp;
