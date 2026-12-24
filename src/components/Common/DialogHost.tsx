import React, { useEffect, useId, useRef, useState, useSyncExternalStore } from "react";
import { currentDialog, subscribeDialogs, type DialogRequest } from "../../dialogs";
import "./dialog.css";

const DialogView: React.FC<{ request: DialogRequest }> = ({ request }) => {
  const ref = useRef<HTMLDialogElement>(null);
  const inputRef = useRef<HTMLInputElement>(null);
  const [value, setValue] = useState(request.input?.value ?? "");
  const [choice, setChoice] = useState(request.choice?.value ?? "");
  const [error, setError] = useState<string | null>(null);
  const titleId = useId();
  const bodyId = useId();
  const { input } = request;

  // Native modal: the browser traps focus, blocks the page behind it and
  // returns focus to the opener afterwards.
  useEffect(() => {
    const dialog = ref.current;
    if (!dialog) return;
    dialog.showModal();
    const field = inputRef.current;
    if (field) {
      const dot = input?.selectStem ? field.value.lastIndexOf(".") : -1;
      field.focus();
      field.setSelectionRange(0, dot > 0 ? dot : field.value.length);
    } else {
      dialog.querySelector<HTMLElement>("[data-primary]")?.focus();
    }
    return () => dialog.close();
    // One view per request (keyed), so this runs once.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const press = (button: string) => {
    if (input && button !== request.cancelId) {
      const problem = value.trim() ? (input.validate?.(value.trim()) ?? null) : "Bu alan boş bırakılamaz.";
      if (problem) {
        setError(problem);
        inputRef.current?.focus();
        return;
      }
    }
    request.settle({ button, value, choice });
  };

  const primary = request.buttons.find((item) => item.primary) ?? request.buttons[0];

  return (
    <dialog
      ref={ref}
      className="os-dialog"
      aria-labelledby={titleId}
      aria-describedby={request.body ? bodyId : undefined}
      onCancel={(event) => {
        event.preventDefault();
        request.settle({ button: request.cancelId, value, choice });
      }}
      // Desktop shortcuts must not act on the windows behind the dialog.
      onKeyDown={(event) => event.stopPropagation()}
    >
      <form
        onSubmit={(event) => {
          event.preventDefault();
          press(primary.id);
        }}
      >
        <div className="os-dialog-content">
          <h2 id={titleId}>{request.title}</h2>
          {request.body && <p id={bodyId}>{request.body}</p>}
          {input && (
            <label className="os-dialog-field">
              <span>{input.label}</span>
              <input
                ref={inputRef}
                type="text"
                value={value}
                placeholder={input.placeholder}
                aria-invalid={error !== null}
                spellCheck={false}
                autoComplete="off"
                onChange={(event) => {
                  setValue(event.target.value);
                  setError(null);
                }}
              />
              {error && (
                <span className="os-dialog-error" role="alert">
                  {error}
                </span>
              )}
            </label>
          )}
          {request.choice && (
            <label className="os-dialog-field">
              <span>{request.choice.label}</span>
              <select value={choice} onChange={(event) => setChoice(event.target.value)}>
                {request.choice.options.map((option) => (
                  <option key={option.value} value={option.value}>
                    {option.label}
                  </option>
                ))}
              </select>
            </label>
          )}
        </div>
        <div className="os-dialog-buttons">
          {request.buttons.map((button) => (
            <button
              key={button.id}
              type="button"
              className={button.primary ? "primary" : undefined}
              data-primary={button.primary || undefined}
              onClick={() => press(button.id)}
            >
              {button.label}
            </button>
          ))}
        </div>
        {/* Lets Enter in the text box submit the form. */}
        {input && <button type="submit" hidden />}
      </form>
    </dialog>
  );
};

export const DialogHost: React.FC = () => {
  const request = useSyncExternalStore(subscribeDialogs, currentDialog);
  return request ? <DialogView key={request.key} request={request} /> : null;
};

export default DialogHost;
