import React, { useEffect, useId, useState } from "react";
import {
  Play,
  Pause,
  Plus,
  Trash2,
  FolderOpen,
  FileText,
  Activity,
  Globe,
  Database,
} from "../Common/FluentIcons";
import { useSystem } from "../../context/SystemContext";
import { osConfirm } from "../../dialogs";
import { OS_USER } from "../../osUser";
import {
  createTorrent,
  DEFAULT_TORRENTS,
  isComplete,
  parseTorrent,
  parseTorrentLink,
  tickTorrent,
  toggleTorrent,
  TORRENT_STORAGE_KEY,
  trackerHost,
  type TorrentItem,
  type TorrentStatus,
} from "./torrentList";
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
import "./torrent.css";

/** "all", a status, or the host of a tracker */
type Filter =
  | { by: "all" }
  | { by: "status"; status: TorrentStatus }
  | { by: "tracker"; host: string };

const STATUS_LABELS: Record<TorrentStatus, string> = {
  downloading: "İndiriliyor",
  seeding: "Gönderiliyor",
  paused: "Duraklatıldı",
};

const DETAIL_TABS = [
  { id: "general", label: "Genel", Icon: FileText },
  { id: "trackers", label: "İzleyiciler", Icon: Database },
  { id: "peers", label: "Eşler", Icon: Globe },
  { id: "speed", label: "Hız", Icon: Activity },
  { id: "files", label: "İçerik", Icon: FolderOpen },
] as const;

type DetailTab = (typeof DETAIL_TABS)[number]["id"];

const onePlace = new Intl.NumberFormat("tr-TR", {
  minimumFractionDigits: 1,
  maximumFractionDigits: 1,
});

const sumOf = (items: TorrentItem[], key: "downSpeed" | "upSpeed") =>
  items.reduce((sum, item) => sum + item[key], 0);

const matchesFilter = (item: TorrentItem, filter: Filter) => {
  if (filter.by === "status") return item.status === filter.status;
  if (filter.by === "tracker") {
    return item.trackers.some((tracker) => trackerHost(tracker.url) === filter.host);
  }
  return true;
};

/** Smallest top of the graph scale: 3 MB/s */
const MIN_GRAPH_SPEED = 3 * 1024;

const Progress: React.FC<{ label: string; percent: number; seeding?: boolean }> = ({
  label,
  percent,
  seeding,
}) => (
  <div className="torrent-progress-cell">
    <div
      className="torrent-progress"
      role="progressbar"
      aria-label={label}
      aria-valuenow={percent}
    >
      <div
        className={`torrent-progress-fill ${seeding ? "seeding" : ""}`}
        style={{ width: `${percent}%` }}
      />
    </div>
    <span>%{percent}</span>
  </div>
);

export const TorrentClientApp: React.FC = () => {
  const { isOnline } = useSystem();
  const [{ torrents, down, up }, setState] = useState(() => ({
    torrents: readList(TORRENT_STORAGE_KEY, parseTorrent, DEFAULT_TORRENTS),
    down: emptyHistory(),
    up: emptyHistory(),
  }));
  const [selectedId, setSelectedId] = useState(
    () => (torrents.find((t) => t.status === "downloading") ?? torrents[0])?.id ?? "",
  );
  const [filter, setFilter] = useState<Filter>({ by: "all" });
  const [detailTab, setDetailTab] = useState<DetailTab>("general");
  const [isAdding, setIsAdding] = useState(false);
  const [link, setLink] = useState("");
  const [linkError, setLinkError] = useState("");
  const titleId = useId();
  const errorId = useId();

  const updateTorrents = (update: (items: TorrentItem[]) => TorrentItem[]) =>
    setState((prev) => ({ ...prev, torrents: update(prev.torrents) }));

  useEffect(() => {
    writeList(TORRENT_STORAGE_KEY, torrents);
  }, [torrents]);

  // One second of transfer; without a network everything just waits.
  useEffect(() => {
    const interval = window.setInterval(() => {
      setState((prev) => {
        const downSpeed = isOnline ? sumOf(prev.torrents, "downSpeed") : 0;
        const upSpeed = isOnline ? sumOf(prev.torrents, "upSpeed") : 0;
        const idle = [downSpeed, upSpeed, ...prev.down, ...prev.up].every((v) => v === 0);
        if (idle) return prev;
        return {
          torrents: isOnline
            ? prev.torrents.map((item) => tickTorrent(item, () => Math.random() - 0.5))
            : prev.torrents,
          down: pushSample(prev.down, downSpeed),
          up: pushSample(prev.up, upSpeed),
        };
      });
    }, 1000);
    return () => window.clearInterval(interval);
  }, [isOnline]);

  const closeAddForm = () => {
    setIsAdding(false);
    setLink("");
    setLinkError("");
  };

  const handleAdd = (e: React.FormEvent) => {
    e.preventDefault();
    const parsed = parseTorrentLink(link);
    if (!parsed) {
      setLinkError("Geçerli bir magnet bağlantısı veya .torrent adresi girin.");
      return;
    }
    if (parsed.hash && torrents.some((t) => t.hash === parsed.hash)) {
      setLinkError("Bu torrent zaten listede.");
      return;
    }
    const item = createTorrent(parsed.name, parsed.hash, Date.now());
    updateTorrents((items) => [item, ...items]);
    setFilter({ by: "all" });
    setSelectedId(item.id);
    closeAddForm();
  };

  const handleToggle = (id: string) =>
    updateTorrents((items) =>
      items.map((item) => (item.id === id ? toggleTorrent(item) : item)),
    );

  const handleDelete = async (item: TorrentItem) => {
    const confirmed = await osConfirm({
      title: "Torrent kaldırılsın mı?",
      body: `"${item.name}" aktarım listesinden kaldırılacak.`,
      confirmLabel: "Kaldır",
    });
    if (confirmed) {
      updateTorrents((items) => items.filter((other) => other.id !== item.id));
    }
  };

  const visible = torrents.filter((item) => matchesFilter(item, filter));
  const selected = visible.find((item) => item.id === selectedId);
  const trackerHosts = [
    ...new Set(torrents.flatMap((t) => t.trackers.map((tracker) => trackerHost(tracker.url)))),
  ].sort();
  const isLive = (item: TorrentItem) => isOnline && item.status !== "paused";
  /** Speeds and peers drop to zero while paused or offline. */
  const live = (item: TorrentItem, value: number) => (isLive(item) ? value : 0);
  const remaining = (item: TorrentItem) =>
    isOnline && item.status === "downloading"
      ? remainingTime(item.downloadedBytes, item.totalBytes, item.downSpeed)
      : "∞";
  const statusOf = (item: TorrentItem) =>
    isOnline || item.status === "paused"
      ? { className: item.status, label: STATUS_LABELS[item.status] }
      : { className: "waiting", label: "Bağlantı yok" };

  const renderFilter = (key: string, label: string, value: Filter, active: boolean) => (
    <button
      key={key}
      type="button"
      className={`torrent-sidebar-item ${active ? "active" : ""}`}
      aria-pressed={active}
      title={label}
      onClick={() => setFilter(value)}
    >
      <span className="torrent-sidebar-label">{label}</span>
      <span className="torrent-sidebar-badge">
        {torrents.filter((item) => matchesFilter(item, value)).length}
      </span>
    </button>
  );

  const graphMax = Math.max(...down, ...up, MIN_GRAPH_SPEED);

  return (
    <div className="torrent-container">
      <div className="torrent-app" inert={isAdding}>
        <div className="torrent-toolbar">
          <button
            type="button"
            className="torrent-tool-btn add"
            onClick={() => setIsAdding(true)}
            title="Torrent bağlantısı ekle"
            aria-label="Torrent bağlantısı ekle"
          >
            <Plus size={18} />
          </button>
          <div className="torrent-tool-separator" />
          <button
            type="button"
            className="torrent-tool-btn resume"
            disabled={selected?.status !== "paused"}
            onClick={() => selected && handleToggle(selected.id)}
            title="Sürdür"
            aria-label="Seçili torrenti sürdür"
          >
            <Play size={16} />
          </button>
          <button
            type="button"
            className="torrent-tool-btn pause"
            disabled={!selected || selected.status === "paused"}
            onClick={() => selected && handleToggle(selected.id)}
            title="Duraklat"
            aria-label="Seçili torrenti duraklat"
          >
            <Pause size={16} />
          </button>
          <button
            type="button"
            className="torrent-tool-btn remove"
            disabled={!selected}
            onClick={() => selected && void handleDelete(selected)}
            title="Kaldır"
            aria-label="Seçili torrenti kaldır"
          >
            <Trash2 size={16} />
          </button>
          {!isOnline && (
            <span className="torrent-offline" role="status">
              İnternet bağlantısı yok
            </span>
          )}
        </div>

        <div className="torrent-main">
          <div className="torrent-sidebar">
            <div className="torrent-sidebar-section" role="group" aria-label="Durum">
              <div className="torrent-sidebar-title">Durum</div>
              {renderFilter("all", "Tümü", { by: "all" }, filter.by === "all")}
              {(Object.keys(STATUS_LABELS) as TorrentStatus[]).map((status) =>
                renderFilter(
                  status,
                  STATUS_LABELS[status],
                  { by: "status", status },
                  filter.by === "status" && filter.status === status,
                ),
              )}
            </div>
            {trackerHosts.length > 0 && (
              <div className="torrent-sidebar-section" role="group" aria-label="İzleyiciler">
                <div className="torrent-sidebar-title">İzleyiciler</div>
                {trackerHosts.map((host) =>
                  renderFilter(
                    host,
                    host,
                    { by: "tracker", host },
                    filter.by === "tracker" && filter.host === host,
                  ),
                )}
              </div>
            )}
          </div>

          <div className="torrent-content">
            <div className="torrent-grid-container">
              <table className="torrent-table">
                <thead>
                  <tr>
                    <th>Ad</th>
                    <th>Boyut</th>
                    <th>İlerleme</th>
                    <th>Durum</th>
                    <th>Tohum</th>
                    <th>Eş</th>
                    <th>İnd. Hızı</th>
                    <th>Gön. Hızı</th>
                    <th>Kalan</th>
                  </tr>
                </thead>
                <tbody>
                  {visible.map((t) => {
                    const status = statusOf(t);
                    return (
                      <tr
                        key={t.id}
                        className={selectedId === t.id ? "selected" : ""}
                        onClick={() => setSelectedId(t.id)}
                        onDoubleClick={() => handleToggle(t.id)}
                      >
                        <td className="torrent-name-cell">
                          <button
                            type="button"
                            className="torrent-name-btn"
                            aria-pressed={selectedId === t.id}
                            title={t.name}
                          >
                            {t.name}
                          </button>
                        </td>
                        <td>{formatSize(t.totalBytes)}</td>
                        <td>
                          <Progress
                            label={`${t.name} ilerlemesi`}
                            percent={percentOf(t.downloadedBytes, t.totalBytes)}
                            seeding={isComplete(t)}
                          />
                        </td>
                        <td>
                          <span className={`torrent-status ${status.className}`}>
                            {status.label}
                          </span>
                        </td>
                        <td>{`${live(t, t.seedsConnected)} (${t.seedsTotal})`}</td>
                        <td>{`${live(t, t.peersConnected)} (${t.peersTotal})`}</td>
                        <td>{formatSpeed(live(t, t.downSpeed))}</td>
                        <td>{formatSpeed(live(t, t.upSpeed))}</td>
                        <td>{remaining(t)}</td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
              {visible.length === 0 && (
                <p className="torrent-empty" role="status">
                  Burada torrent yok
                </p>
              )}
            </div>

            {selected && (
              <div className="torrent-details">
                <div className="torrent-details-tabs" role="group" aria-label="Torrent ayrıntıları">
                  {DETAIL_TABS.map(({ id, label, Icon }) => (
                    <button
                      key={id}
                      type="button"
                      className={`torrent-details-tab ${detailTab === id ? "active" : ""}`}
                      aria-pressed={detailTab === id}
                      onClick={() => setDetailTab(id)}
                    >
                      <Icon size={12} /> {label}
                    </button>
                  ))}
                </div>

                <div className="torrent-details-content">
                  {detailTab === "general" && (
                    <dl className="torrent-props">
                      <dt>Kayıt yolu:</dt>
                      <dd>{`C:\\Users\\${OS_USER.folderName}\\Downloads`}</dd>
                      <dt>Bilgi karması:</dt>
                      <dd className="torrent-mono">{selected.hash}</dd>
                      <dt>İndirilen:</dt>
                      <dd>
                        {formatSize(selected.downloadedBytes)} / {formatSize(selected.totalBytes)}
                      </dd>
                      <dt>Gönderilen:</dt>
                      <dd>{formatSize(selected.uploadedBytes)}</dd>
                      <dt>Tohumlar:</dt>
                      <dd>
                        {live(selected, selected.seedsConnected)} bağlı (toplam{" "}
                        {selected.seedsTotal})
                      </dd>
                      <dt>Eşler:</dt>
                      <dd>
                        {live(selected, selected.peersConnected)} bağlı (toplam{" "}
                        {selected.peersTotal})
                      </dd>
                    </dl>
                  )}

                  {detailTab === "trackers" && (
                    <table className="torrent-detail-table">
                      <thead>
                        <tr>
                          <th>Adres</th>
                          <th>Durum</th>
                          <th>Eş</th>
                          <th>İleti</th>
                        </tr>
                      </thead>
                      <tbody>
                        {selected.trackers.map((tracker) => {
                          const works = isLive(selected) && !tracker.error;
                          return (
                            <tr key={tracker.url}>
                              <td className="torrent-mono">{tracker.url}</td>
                              <td>
                                <span
                                  className={`torrent-status ${works ? "seeding" : "error"}`}
                                >
                                  {works ? "Çalışıyor" : "Çalışmıyor"}
                                </span>
                              </td>
                              <td>{works ? tracker.peers : 0}</td>
                              <td>
                                {isOnline ? tracker.error || "—" : "İnternet bağlantısı yok"}
                              </td>
                            </tr>
                          );
                        })}
                      </tbody>
                    </table>
                  )}

                  {detailTab === "peers" &&
                    (isLive(selected) ? (
                      <table className="torrent-detail-table">
                        <thead>
                          <tr>
                            <th>IP adresi</th>
                            <th>İstemci</th>
                            <th>İlerleme</th>
                            <th>İnd. hızı</th>
                            <th>Gön. hızı</th>
                            <th>Ülke</th>
                          </tr>
                        </thead>
                        <tbody>
                          {selected.peers.map((peer) => (
                            <tr key={peer.ip}>
                              <td className="torrent-mono">{peer.ip}</td>
                              <td>{peer.client}</td>
                              <td>%{onePlace.format(peer.progress)}</td>
                              <td>{formatSpeed(peer.downSpeed)}</td>
                              <td>{formatSpeed(peer.upSpeed)}</td>
                              <td>{peer.country}</td>
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    ) : (
                      <p className="torrent-empty">Bağlı eş yok</p>
                    ))}

                  {detailTab === "speed" && (
                    <div className="torrent-speed">
                      <div className="torrent-legend">
                        <span className="down">
                          Toplam indirme: {formatSpeed(isOnline ? sumOf(torrents, "downSpeed") : 0)}
                        </span>
                        <span className="up">
                          Toplam gönderme: {formatSpeed(isOnline ? sumOf(torrents, "upSpeed") : 0)}
                        </span>
                      </div>
                      <svg
                        className="torrent-chart"
                        viewBox="0 0 100 100"
                        preserveAspectRatio="none"
                        role="img"
                        aria-label="Son bir dakikanın indirme ve gönderme hızı grafiği"
                      >
                        <polyline className="down" points={graphPoints(down, graphMax)} />
                        <polyline className="up" points={graphPoints(up, graphMax)} />
                      </svg>
                    </div>
                  )}

                  {detailTab === "files" && (
                    <table className="torrent-detail-table">
                      <thead>
                        <tr>
                          <th>Ad</th>
                          <th>Boyut</th>
                          <th>İlerleme</th>
                          <th>Öncelik</th>
                        </tr>
                      </thead>
                      <tbody>
                        <tr>
                          <td>{selected.name}</td>
                          <td>{formatSize(selected.totalBytes)}</td>
                          <td>
                            <Progress
                              label="Dosya ilerlemesi"
                              percent={percentOf(selected.downloadedBytes, selected.totalBytes)}
                              seeding={isComplete(selected)}
                            />
                          </td>
                          <td>Normal</td>
                        </tr>
                      </tbody>
                    </table>
                  )}
                </div>
              </div>
            )}
          </div>
        </div>
      </div>

      {isAdding && (
        <div
          className="torrent-modal-overlay"
          onKeyDown={(e) => {
            if (e.key !== "Escape") return;
            e.stopPropagation();
            closeAddForm();
          }}
        >
          <form
            className="torrent-modal"
            role="dialog"
            aria-modal="true"
            aria-labelledby={titleId}
            onSubmit={handleAdd}
          >
            <h3 id={titleId} className="torrent-modal-title">
              Torrent Bağlantısı Ekle
            </h3>
            <label className="torrent-field">
              <span>Magnet bağlantısını veya .torrent adresini buraya yapıştırın:</span>
              <textarea
                className="torrent-input"
                placeholder="magnet:?xt=urn:btih:…"
                value={link}
                onChange={(e) => {
                  setLink(e.target.value);
                  setLinkError("");
                }}
                onKeyDown={(e) => {
                  if (e.key !== "Enter" || e.shiftKey) return;
                  e.preventDefault();
                  e.currentTarget.form?.requestSubmit();
                }}
                aria-invalid={linkError !== ""}
                aria-describedby={linkError ? errorId : undefined}
                spellCheck={false}
                autoFocus
              />
            </label>
            {linkError && (
              <p id={errorId} className="torrent-field-error" role="alert">
                {linkError}
              </p>
            )}
            <div className="torrent-modal-buttons">
              <button type="button" className="torrent-btn" onClick={closeAddForm}>
                İptal
              </button>
              <button type="submit" className="torrent-btn primary">
                İndir
              </button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
};
export default TorrentClientApp;
