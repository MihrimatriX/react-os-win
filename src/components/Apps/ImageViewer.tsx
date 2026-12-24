import React, { useMemo, useState } from "react";
import { useSystem } from "../../context/SystemContext";
import { useFS } from "../../context/FSContext";
import { osAlert, osConfirm } from "../../dialogs";
import { notify } from "../../notifications";
import { userPath } from "../../osUser";
import { RECYCLE_BIN, getParentNode } from "../../vfs/vfsOps";
import { Image, Trash2, Wallpaper, ChevronLeft } from "../Common/FluentIcons";
import { collectImages, imageSource } from "./imageFiles";
import "./imageviewer.css";

interface ImageViewerProps {
  params?: {
    fileName?: string;
    content?: string;
    filePath?: string[];
  };
}

interface OpenImage {
  name: string;
  filePath: string[];
  /** Content the opener passed on; the stored file wins. */
  content?: string;
}

export const ImageViewerApp: React.FC<ImageViewerProps> = ({ params }) => {
  const { setWallpaper } = useSystem();
  const { fs, deleteNode } = useFS();

  // null shows the gallery.
  const [openImage, setOpenImage] = useState<OpenImage | null>(() =>
    params?.fileName || params?.content
      ? {
          name: params.fileName ?? "Resim",
          filePath: params.filePath ?? userPath("Desktop"),
          content: params.content,
        }
      : null,
  );
  const [brokenSource, setBrokenSource] = useState<string | null>(null);
  const gallery = useMemo(() => collectImages(fs), [fs]);

  const storedContent = openImage
    ? getParentNode(fs, [...openImage.filePath, openImage.name])?.content
    : undefined;
  const source = imageSource(storedContent ?? openImage?.content ?? "");
  const canShow = source !== "" && source !== brokenSource;

  const handleSetWallpaper = async () => {
    if (!openImage) return;
    if (setWallpaper(source)) {
      notify({
        appId: "imageviewer",
        appName: "Fotoğraflar",
        title: "Masaüstü arka planı değiştirildi",
        body: openImage.name,
      });
    } else {
      await osAlert(
        "Arka plan kaydedilemedi",
        "Depolama alanı dolu. Resim yalnızca bu oturum boyunca arka plan olarak kalacak.",
      );
    }
  };

  const handleDelete = async () => {
    if (!openImage) return;
    const inBin = openImage.filePath[0] === RECYCLE_BIN;
    const agreed = await osConfirm({
      title: "Resmi sil",
      body: inBin
        ? `"${openImage.name}" kalıcı olarak silinsin mi?`
        : `"${openImage.name}" Geri Dönüşüm Kutusu'na taşınsın mı?`,
      confirmLabel: "Sil",
    });
    if (!agreed) return;
    const problem = deleteNode(openImage.filePath, openImage.name);
    if (problem) await osAlert("Resim silinemedi", problem);
    else setOpenImage(null);
  };

  return (
    <div className="imageviewer-container">
      <div className="imageviewer-toolbar">
        {openImage ? (
          <>
            <div className="imageviewer-heading">
              <button
                type="button"
                className="imageviewer-btn"
                onClick={() => setOpenImage(null)}
                title="Galeriye dön"
                aria-label="Galeriye dön"
              >
                <ChevronLeft size={14} /> <span>Galeri</span>
              </button>
              <span className="imageviewer-title" title={openImage.name}>
                {openImage.name}
              </span>
            </div>

            <div className="imageviewer-actions">
              <button
                type="button"
                className="imageviewer-btn accent"
                onClick={() => void handleSetWallpaper()}
                disabled={!canShow}
                title="Masaüstü arka planı yap"
                aria-label="Masaüstü arka planı yap"
              >
                <Wallpaper size={14} /> <span>Arka plan yap</span>
              </button>
              <button
                type="button"
                className="imageviewer-btn danger"
                onClick={() => void handleDelete()}
                disabled={storedContent === undefined}
                title="Sil"
                aria-label="Resmi sil"
              >
                <Trash2 size={14} /> <span>Sil</span>
              </button>
            </div>
          </>
        ) : (
          <span className="imageviewer-title">Galeri</span>
        )}
      </div>

      {openImage ? (
        <div className="imageviewer-viewport">
          {canShow ? (
            <img
              src={source}
              alt={openImage.name}
              className="imageviewer-img"
              onError={() => setBrokenSource(source)}
            />
          ) : (
            <div className="gallery-empty" role="alert">
              <Image size={40} />
              <span>Bu resim görüntülenemiyor.</span>
              <small>Dosya boş, bozuk, silinmiş veya desteklenmeyen bir biçimde olabilir.</small>
            </div>
          )}
        </div>
      ) : (
        <div className="imageviewer-gallery">
          <h2 className="gallery-title">Tüm fotoğraflar</h2>
          {gallery.length > 0 ? (
            <div className="gallery-grid">
              {gallery.map((image) => (
                <button
                  type="button"
                  key={[...image.filePath, image.name].join("/")}
                  className="gallery-card"
                  onClick={() => setOpenImage(image)}
                  title={image.name}
                >
                  <img
                    src={imageSource(image.content)}
                    alt=""
                    className="gallery-card-thumb"
                    loading="lazy"
                  />
                  <span className="gallery-card-name">{image.name}</span>
                </button>
              ))}
            </div>
          ) : (
            <div className="gallery-empty">
              <Image size={40} />
              <span>Kayıtlı fotoğraf yok.</span>
              <small>MS Paint ile çizim yapabilir veya Kamera ile fotoğraf çekebilirsiniz.</small>
            </div>
          )}
        </div>
      )}
    </div>
  );
};

export default ImageViewerApp;
