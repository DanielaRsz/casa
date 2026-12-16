import { useId, type InputHTMLAttributes, type TextareaHTMLAttributes } from "react";
import { PasswordInput } from "./PasswordInput";

type Common = { label: string; name: string; error?: string | undefined; hint?: string };
type InputProps = Common & { multiline?: false } & Omit<InputHTMLAttributes<HTMLInputElement>, "name">;
type TextareaProps = Common & { multiline: true } & Omit<TextareaHTMLAttributes<HTMLTextAreaElement>, "name">;

const CONTROL =
  "w-full rounded-xl border bg-white px-3 py-2.5 text-base text-neutral-900 placeholder:text-neutral-400 " +
  "focus:outline-2 focus:outline-offset-1 focus:outline-brand";

/** Campo con etiqueta, ayuda y error en español debajo. El texto mide 16 px para evitar el zoom de Safari. */
export function Field(props: InputProps | TextareaProps) {
  const id = useId();
  const { label, name, error, hint } = props;
  const describedBy = [hint ? `${id}-hint` : null, error ? `${id}-error` : null].filter(Boolean).join(" ");
  const borderClass = error ? "border-red-500" : "border-neutral-300";
  const shared = {
    id,
    name,
    "aria-invalid": error ? true : undefined,
    "aria-describedby": describedBy || undefined,
    className: `${CONTROL} ${borderClass}`,
  };

  return (
    <div className="flex flex-col gap-1.5">
      <label htmlFor={id} className="text-sm font-medium text-neutral-800">
        {label}
      </label>
      {props.multiline ? (
        <textarea {...stripCommon(props)} {...shared} rows={props.rows ?? 3} />
      ) : props.type === "password" ? (
        <PasswordInput {...stripCommon(props)} {...shared} />
      ) : (
        <input {...stripCommon(props)} {...shared} />
      )}
      {hint ? (
        <p id={`${id}-hint`} className="text-xs text-neutral-500">
          {hint}
        </p>
      ) : null}
      {error ? (
        <p id={`${id}-error`} className="text-sm text-red-600">
          {error}
        </p>
      ) : null}
    </div>
  );
}

function stripCommon<T extends Common & { multiline?: boolean }>(props: T) {
  const { label: _label, name: _name, error: _error, hint: _hint, multiline: _multiline, ...rest } = props;
  return rest;
}
