import React, { useState } from "react";
import { osConfirm } from "../../dialogs";
import { DEFAULT_BIOS_SETTINGS, saveBiosSettings } from "./biosSettings";
import "./bios.css";
import "./biosSetup.css";

interface Props {
  title: string;
  password: string;
  onUnlock: () => void;
  /** Leaves without the password; without it the prompt cannot be skipped. */
  onCancel?: () => void;
}

/** Full-screen BIOS password question, for the setup and for the start-up. */
export const BiosPasswordPrompt: React.FC<Props> = ({ title, password, onUnlock, onCancel }) => {
  const [value, setValue] = useState("");
  const [failed, setFailed] = useState(false);

  // The way out of a forgotten password, like the jumper on a real board.
  const clearCmos = async () => {
    const agreed = await osConfirm({
      title: "CMOS temizlensin mi?",
      body: "Şifreler dahil tüm BIOS ayarları fabrika değerlerine döner.",
      confirmLabel: "Temizle",
    });
    if (!agreed) return;
    saveBiosSettings(DEFAULT_BIOS_SETTINGS);
    onUnlock();
  };

  return (
    <form
      className="bios-lock"
      onSubmit={(event) => {
        event.preventDefault();
        if (value === password) return onUnlock();
        setFailed(true);
        setValue("");
      }}
    >
      <label htmlFor="bios-lock-password">{title}</label>
      <input
        id="bios-lock-password"
        type="password"
        className="bios-input"
        autoComplete="off"
        autoFocus
        value={value}
        aria-invalid={failed}
        aria-describedby={failed ? "bios-lock-error" : undefined}
        onChange={(event) => {
          setValue(event.target.value);
          setFailed(false);
        }}
      />
      <div id="bios-lock-error" className="bios-lock-error" role="alert">
        {failed && "Şifre yanlış. Yeniden deneyin."}
      </div>
      <div className="bios-lock-actions">
        <button type="submit" className="bios-button">
          Tamam
        </button>
        {onCancel && (
          <button type="button" className="bios-button secondary" onClick={onCancel}>
            İptal
          </button>
        )}
        <button type="button" className="bios-button secondary" onClick={() => void clearCmos()}>
          CMOS'u Temizle
        </button>
      </div>
    </form>
  );
};
