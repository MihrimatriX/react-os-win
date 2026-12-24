import { describe, expect, it } from "vitest";
import {
  createDownload,
  DEFAULT_DOWNLOADS,
  fileNameFromUrl,
  parseDownload,
  parseDownloadUrl,
  tickDownload,
} from "./fdmDownloads";
import {
  createTorrent,
  DEFAULT_TORRENTS,
  parseTorrent,
  parseTorrentLink,
  tickTorrent,
  toggleTorrent,
} from "./torrentList";
import { formatDuration, formatSize, formatSpeed, graphPoints, percentOf } from "./transfers";

describe("transfer formatting", () => {
  it("uses Turkish decimals", () => {
    expect(formatSize(4423680000)).toBe("4,12 GB");
    expect(formatSize(330301440)).toBe("315 MB");
    expect(formatSpeed(8450)).toBe("8,3 MB/s");
    expect(formatSpeed(0)).toBe("0 KB/s");
    expect(formatDuration(3700)).toBe("1 sa 1 dk");
    expect(formatDuration(0.2)).toBe("1 sn");
  });

  it("reaches 100 percent only when finished", () => {
    expect(percentOf(999, 1000)).toBe(99);
    expect(percentOf(1000, 1000)).toBe(100);
  });

  it("spreads the graph over the full width", () => {
    const points = graphPoints([0, 5, 10], 10).split(" ");
    expect(points[0]).toBe("0.00,98.00");
    expect(points[2]).toBe("100.00,6.00");
  });
});

describe("downloads", () => {
  it("accepts only real download addresses", () => {
    expect(parseDownloadUrl("ornek.com/a.zip")?.href).toBe("https://ornek.com/a.zip");
    expect(parseDownloadUrl("ftp://ornek.com/a.zip")?.protocol).toBe("ftp:");
    for (const bad of ["", "merhaba", "javascript:alert(1)", "bir iki.com"]) {
      expect(parseDownloadUrl(bad)).toBeNull();
    }
  });

  it("names the file after the address", () => {
    expect(fileNameFromUrl(new URL("https://a.com/x/T%C3%BCrk%C3%A7e.pdf?y=1"))).toBe("Türkçe.pdf");
    expect(fileNameFromUrl(new URL("https://a.com/100%25%zz"))).toBe("100%25%zz");
    expect(fileNameFromUrl(new URL("https://a.com/"))).toBe("a.com");
  });

  it("finishes exactly at the file size", () => {
    let item = createDownload(new URL("https://a.com/b.iso"), 1);
    for (let i = 0; i < 200; i += 1) item = tickDownload(item, 0);
    expect(item).toMatchObject({ status: "completed", speed: 0, downloadedBytes: item.totalBytes });
  });

  it("drops damaged saved entries", () => {
    const [good] = DEFAULT_DOWNLOADS;
    expect(parseDownload(JSON.parse(JSON.stringify(good)))).toEqual(good);
    for (const bad of [null, 5, [], { ...good, totalBytes: 0 }, { ...good, status: "x" }]) {
      expect(parseDownload(bad)).toBeNull();
    }
  });
});

describe("torrents", () => {
  const hex = "c7cf12aa2190af2c2d8c3e59b01cef6d8a29de2b";

  it("reads the hash and name of a magnet link", () => {
    expect(parseTorrentLink(`magnet:?xt=urn:btih:${hex}&dn=T%C3%BCrk%20filmi+1`)).toEqual({
      hash: hex.toUpperCase(),
      name: "Türk filmi 1",
    });
    expect(parseTorrentLink(`magnet:?xt=urn:btih:${"A".repeat(31)}B`)?.hash).toBe(
      `${"0".repeat(39)}1`,
    );
  });

  it("rejects links without a usable torrent", () => {
    for (const bad of ["", "merhaba", "magnet:?dn=x", "magnet:?xt=urn:btih:123", "https://a.com/x.zip"]) {
      expect(parseTorrentLink(bad)).toBeNull();
    }
    expect(parseTorrentLink("https://a.com/debian.iso.torrent")).toEqual({
      name: "debian.iso",
      hash: "",
    });
  });

  it("gives every new torrent a 40-digit hash", () => {
    expect(createTorrent("x", "", 1).hash).toMatch(/^[0-9A-F]{40}$/);
  });

  it("seeds after the last byte and stops receiving", () => {
    let item = DEFAULT_TORRENTS[1];
    for (let i = 0; i < 60; i += 1) item = tickTorrent(item, () => 0);
    expect(item).toMatchObject({ status: "seeding", downSpeed: 0, downloadedBytes: item.totalBytes });
    expect(item.peers.every((peer) => peer.downSpeed === 0)).toBe(true);
    expect(toggleTorrent(toggleTorrent(item)).status).toBe("seeding");
  });

  it("drops damaged saved entries", () => {
    const [good] = DEFAULT_TORRENTS;
    expect(parseTorrent(JSON.parse(JSON.stringify(good)))).toEqual(good);
    for (const bad of [null, { ...good, hash: "12" }, { ...good, peers: [{}] }, { ...good, upSpeed: "1" }]) {
      expect(parseTorrent(bad)).toBeNull();
    }
  });
});
