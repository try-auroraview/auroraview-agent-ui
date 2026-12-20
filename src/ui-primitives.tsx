"use client";

import {
  forwardRef,
  useCallback,
  useEffect,
  useId,
  useMemo,
  useRef,
  useState,
  type ButtonHTMLAttributes,
  type CSSProperties,
  type InputHTMLAttributes,
  type KeyboardEvent,
  type PointerEvent,
  type ReactNode,
  type TextareaHTMLAttributes,
} from "react";
import { useOverlayOcclusion } from "./overlay-context.js";
import { CompositionBoundary } from "./input-boundary.js";
import type { AgentBadgeTone } from "./collapsible.js";

function cx(...parts: (string | false | null | undefined)[]): string {
  return parts.filter(Boolean).join(" ");
}

function clamp(value: number, min: number, max: number): number {
  if (Number.isNaN(value)) return min;
  return Math.min(max, Math.max(min, value));
}

function snapToStep(value: number, min: number, max: number, step: number): number {
  const safeStep = step > 0 ? step : 1;
  const steps = Math.round((value - min) / safeStep);
  const precision = (String(safeStep).split(".")[1] ?? "").length;
  return Number(clamp(min + steps * safeStep, min, max).toFixed(precision));
}

/* -------------------------------------------------------------------------- */
/* 1. AgentButton                                                             */
/* -------------------------------------------------------------------------- */

export type AgentButtonVariant = "primary" | "secondary" | "subtle" | "outline" | "ghost" | "danger";
export type AgentButtonSize = "xs" | "sm" | "md" | "lg";

export interface AgentButtonProps extends ButtonHTMLAttributes<HTMLButtonElement> {
  variant?: AgentButtonVariant;
  size?: AgentButtonSize;
  loading?: boolean;
  leftIcon?: ReactNode;
  rightIcon?: ReactNode;
  fullWidth?: boolean;
}

export const AgentButton = forwardRef<HTMLButtonElement, AgentButtonProps>(function AgentButton(
  {
    variant = "secondary",
    size = "md",
    loading = false,
    leftIcon,
    rightIcon,
    fullWidth = false,
    disabled,
    type = "button",
    className,
    children,
    ...rest
  },
  ref,
) {
  const isDisabled = Boolean(disabled || loading);
  return (
    <button
      ref={ref}
      type={type}
      disabled={isDisabled}
      aria-busy={loading || undefined}
      data-variant={variant}
      data-size={size}
      data-loading={loading ? "true" : undefined}
      data-full-width={fullWidth ? "true" : undefined}
      className={cx("av-ui-btn", className)}
      {...rest}
    >
      {loading ? (
        <span className="av-ui-spinner" aria-hidden="true" />
      ) : (
        leftIcon && (
          <span className="av-ui-btn-icon" aria-hidden="true">
            {leftIcon}
          </span>
        )
      )}
      {children !== undefined && children !== null && (
        <span className="av-ui-btn-label">{children}</span>
      )}
      {!loading && rightIcon && (
        <span className="av-ui-btn-icon" aria-hidden="true">
          {rightIcon}
        </span>
      )}
    </button>
  );
});

/* -------------------------------------------------------------------------- */
/* 2. AgentBadge                                                              */
/* -------------------------------------------------------------------------- */

export type AgentBadgeVariant = "subtle" | "solid" | "outline";

export interface AgentBadgeProps {
  children: ReactNode;
  tone?: AgentBadgeTone;
  variant?: AgentBadgeVariant;
  size?: "sm" | "md";
  dot?: boolean;
  icon?: ReactNode;
  onRemove?: () => void;
  removeLabel?: string;
  className?: string;
  title?: string;
}

export function AgentBadge({
  children,
  tone = "neutral",
  variant = "subtle",
  size = "sm",
  dot = false,
  icon,
  onRemove,
  removeLabel = "Remove",
  className,
  title,
}: AgentBadgeProps) {
  return (
    <span
      className={cx("av-ui-badge", className)}
      data-tone={tone}
      data-variant={variant}
      data-size={size}
      title={title}
    >
      {dot && <span className="av-ui-badge-dot" aria-hidden="true" />}
      {icon && (
        <span className="av-ui-badge-icon" aria-hidden="true">
          {icon}
        </span>
      )}
      <span className="av-ui-badge-text">{children}</span>
      {onRemove && (
        <button
          type="button"
          className="av-ui-badge-remove"
          aria-label={removeLabel}
          onClick={onRemove}
        >
          <svg width="10" height="10" viewBox="0 0 12 12" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" aria-hidden="true">
            <path d="m2.5 2.5 7 7m0-7-7 7" />
          </svg>
        </button>
      )}
    </span>
  );
}

/* -------------------------------------------------------------------------- */
/* 3. AgentTagFilterBar                                                       */
/* -------------------------------------------------------------------------- */

export interface AgentTagFilterOption {
  id: string;
  label: string;
  count?: number;
  tone?: AgentBadgeTone;
  disabled?: boolean;
}

export interface AgentTagFilterBarProps {
  options: readonly AgentTagFilterOption[];
  selected: readonly string[] | ReadonlySet<string>;
  onToggle: (id: string) => void;
  onClear?: () => void;
  label?: string;
  clearLabel?: string;
  className?: string;
}

export function AgentTagFilterBar({
  options,
  selected,
  onToggle,
  onClear,
  label = "Filter",
  clearLabel = "Clear",
  className,
}: AgentTagFilterBarProps) {
  const selectedSet = useMemo(
    () => (selected instanceof Set ? selected : new Set(selected)),
    [selected],
  );

  return (
    <div
      className={cx("av-ui-tag-bar", className)}
      role="group"
      aria-label={label}
    >
      {label && <span className="av-ui-tag-bar-label">{label}</span>}
      <div className="av-ui-tag-bar-list">
        {options.map((opt) => {
          const active = selectedSet.has(opt.id);
          return (
            <button
              key={opt.id}
              type="button"
              disabled={opt.disabled}
              aria-pressed={active}
              data-active={active ? "true" : "false"}
              data-tone={opt.tone ?? "neutral"}
              className="av-ui-tag-chip"
              onClick={() => onToggle(opt.id)}
            >
              <span>{opt.label}</span>
              {opt.count !== undefined && (
                <span className="av-ui-tag-chip-count">{opt.count}</span>
              )}
            </button>
          );
        })}
        {onClear && selectedSet.size > 0 && (
          <button
            type="button"
            className="av-ui-tag-clear"
            onClick={onClear}
          >
            <svg width="11" height="11" viewBox="0 0 12 12" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" aria-hidden="true">
              <path d="m2.5 2.5 7 7m0-7-7 7" />
            </svg>
            <span>{clearLabel}</span>
          </button>
        )}
      </div>
    </div>
  );
}

/* -------------------------------------------------------------------------- */
/* 4. AgentSearchInput                                                        */
/* -------------------------------------------------------------------------- */

export interface AgentSearchInputProps
  extends Omit<InputHTMLAttributes<HTMLInputElement>, "value" | "onChange" | "type" | "onSubmit"> {
  value: string;
  onChange: (value: string) => void;
  onSubmit?: (value: string) => void;
  shortcutHint?: string;
  loading?: boolean;
  clearLabel?: string;
  className?: string;
}

export const AgentSearchInput = forwardRef<HTMLInputElement, AgentSearchInputProps>(
  function AgentSearchInput(
    {
      value,
      onChange,
      onSubmit,
      shortcutHint,
      loading = false,
      clearLabel = "Clear search",
      placeholder = "Search...",
      className,
      disabled,
      onKeyDown,
      "aria-label": ariaLabel,
      ...rest
    },
    ref,
  ) {
    const innerRef = useRef<HTMLInputElement | null>(null);
    const compositionRef = useRef(new CompositionBoundary());

    const assignRef = useCallback(
      (node: HTMLInputElement | null) => {
        innerRef.current = node;
        if (typeof ref === "function") ref(node);
        else if (ref) ref.current = node;
      },
      [ref],
    );

    const handleKeyDown = (event: KeyboardEvent<HTMLInputElement>) => {
      onKeyDown?.(event);
      if (event.defaultPrevented) return;
      if (compositionRef.current.key(event.nativeEvent) !== "ordinary") return;
      if (event.key === "Escape" && value) {
        event.preventDefault();
        onChange("");
      } else if (event.key === "Enter" && onSubmit) {
        onSubmit(value);
      }
    };

    return (
      <div
        className={cx("av-ui-search", className)}
        data-disabled={disabled ? "true" : undefined}
        data-has-value={value ? "true" : undefined}
      >
        <span className="av-ui-search-icon" aria-hidden="true">
          {loading ? (
            <span className="av-ui-spinner" />
          ) : (
            <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
              <circle cx="11" cy="11" r="8" />
              <path d="m21 21-4.3-4.3" />
            </svg>
          )}
        </span>
        <input
          ref={assignRef}
          type="search"
          role="searchbox"
          value={value}
          disabled={disabled}
          placeholder={placeholder}
          aria-label={ariaLabel ?? placeholder}
          className="av-ui-search-input"
          onCompositionStart={() => compositionRef.current.start()}
          onCompositionEnd={(e) => compositionRef.current.finish(e.timeStamp)}
          onChange={(e) => onChange(e.target.value)}
          onKeyDown={handleKeyDown}
          {...rest}
        />
        {value && !disabled ? (
          <button
            type="button"
            className="av-ui-search-clear"
            aria-label={clearLabel}
            onClick={() => {
              onChange("");
              innerRef.current?.focus();
            }}
          >
            <svg width="12" height="12" viewBox="0 0 14 14" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" aria-hidden="true">
              <path d="m3 3 8 8m0-8-8 8" />
            </svg>
          </button>
        ) : shortcutHint ? (
          <kbd className="av-ui-kbd" aria-hidden="true">
            {shortcutHint}
          </kbd>
        ) : null}
      </div>
    );
  },
);

/* -------------------------------------------------------------------------- */
/* 5. AgentField, AgentInput & AgentTextarea                                  */
/* -------------------------------------------------------------------------- */

export interface AgentFieldProps {
  label?: string;
  description?: string;
  error?: string;
  required?: boolean;
  htmlFor?: string;
  className?: string;
  children: ReactNode;
}

export function AgentField({
  label,
  description,
  error,
  required = false,
  htmlFor,
  className,
  children,
}: AgentFieldProps) {
  return (
    <div className={cx("av-ui-field", className)} data-invalid={error ? "true" : undefined}>
      {label && (
        <label className="av-ui-field-label" htmlFor={htmlFor}>
          <span>{label}</span>
          {required && (
            <span className="av-ui-field-required" aria-hidden="true">
              *
            </span>
          )}
        </label>
      )}
      {children}
      {error ? (
        <p className="av-ui-field-error" role="alert">
          {error}
        </p>
      ) : description ? (
        <p className="av-ui-field-desc">{description}</p>
      ) : null}
    </div>
  );
}

export interface AgentInputProps extends InputHTMLAttributes<HTMLInputElement> {
  label?: string;
  description?: string;
  error?: string;
  leading?: ReactNode;
  trailing?: ReactNode;
  containerClassName?: string;
}

export const AgentInput = forwardRef<HTMLInputElement, AgentInputProps>(function AgentInput(
  {
    label,
    description,
    error,
    leading,
    trailing,
    required,
    id: providedId,
    className,
    containerClassName,
    disabled,
    ...rest
  },
  ref,
) {
  const autoId = useId();
  const id = providedId ?? autoId;
  const descId = `${id}-desc`;
  const errId = `${id}-err`;
  const describedBy = error ? errId : description ? descId : undefined;

  const control = (
    <div
      className={cx("av-ui-input-wrap", className)}
      data-invalid={error ? "true" : undefined}
      data-disabled={disabled ? "true" : undefined}
    >
      {leading && (
        <span className="av-ui-input-adorn" aria-hidden="true">
          {leading}
        </span>
      )}
      <input
        ref={ref}
        id={id}
        required={required}
        disabled={disabled}
        aria-invalid={error ? true : undefined}
        aria-describedby={describedBy}
        className="av-ui-input"
        {...rest}
      />
      {trailing && <span className="av-ui-input-adorn">{trailing}</span>}
    </div>
  );

  if (!label && !description && !error) return control;

  return (
    <div className={cx("av-ui-field", containerClassName)} data-invalid={error ? "true" : undefined}>
      {label && (
        <label className="av-ui-field-label" htmlFor={id}>
          <span>{label}</span>
          {required && (
            <span className="av-ui-field-required" aria-hidden="true">
              *
            </span>
          )}
        </label>
      )}
      {control}
      {error ? (
        <p id={errId} className="av-ui-field-error" role="alert">
          {error}
        </p>
      ) : description ? (
        <p id={descId} className="av-ui-field-desc">
          {description}
        </p>
      ) : null}
    </div>
  );
});

export interface AgentTextareaProps extends TextareaHTMLAttributes<HTMLTextAreaElement> {
  label?: string;
  description?: string;
  error?: string;
  containerClassName?: string;
}

export const AgentTextarea = forwardRef<HTMLTextAreaElement, AgentTextareaProps>(
  function AgentTextarea(
    {
      label,
      description,
      error,
      required,
      id: providedId,
      className,
      containerClassName,
      disabled,
      ...rest
    },
    ref,
  ) {
    const autoId = useId();
    const id = providedId ?? autoId;
    const descId = `${id}-desc`;
    const errId = `${id}-err`;
    const describedBy = error ? errId : description ? descId : undefined;

    const control = (
      <textarea
        ref={ref}
        id={id}
        required={required}
        disabled={disabled}
        aria-invalid={error ? true : undefined}
        aria-describedby={describedBy}
        className={cx("av-ui-textarea", className)}
        {...rest}
      />
    );

    if (!label && !description && !error) return control;

    return (
      <div className={cx("av-ui-field", containerClassName)} data-invalid={error ? "true" : undefined}>
        {label && (
          <label className="av-ui-field-label" htmlFor={id}>
            <span>{label}</span>
            {required && (
              <span className="av-ui-field-required" aria-hidden="true">
                *
              </span>
            )}
          </label>
        )}
        {control}
        {error ? (
          <p id={errId} className="av-ui-field-error" role="alert">
            {error}
          </p>
        ) : description ? (
          <p id={descId} className="av-ui-field-desc">
            {description}
          </p>
        ) : null}
      </div>
    );
  },
);

/* -------------------------------------------------------------------------- */
/* 6. AgentSwitch                                                             */
/* -------------------------------------------------------------------------- */

export interface AgentSwitchProps {
  checked: boolean;
  onChange: (checked: boolean) => void;
  label?: string;
  description?: string;
  disabled?: boolean;
  size?: "sm" | "md";
  id?: string;
  className?: string;
  ariaLabel?: string;
}

export function AgentSwitch({
  checked,
  onChange,
  label,
  description,
  disabled = false,
  size = "md",
  id: providedId,
  className,
  ariaLabel,
}: AgentSwitchProps) {
  const autoId = useId();
  const id = providedId ?? autoId;
  const labelId = `${id}-label`;
  const descId = `${id}-desc`;

  const toggle = () => {
    if (!disabled) onChange(!checked);
  };

  return (
    <div
      className={cx("av-ui-switch-row", className)}
      data-disabled={disabled ? "true" : undefined}
      data-size={size}
    >
      <button
        id={id}
        type="button"
        role="switch"
        aria-checked={checked}
        aria-labelledby={label ? labelId : undefined}
        aria-label={!label ? (ariaLabel ?? "Toggle") : undefined}
        aria-describedby={description ? descId : undefined}
        disabled={disabled}
        data-checked={checked ? "true" : "false"}
        data-size={size}
        className="av-ui-switch"
        onClick={toggle}
      >
        <span className="av-ui-switch-thumb" aria-hidden="true" />
      </button>
      {(label || description) && (
        <div className="av-ui-switch-copy" onClick={toggle}>
          {label && (
            <span id={labelId} className="av-ui-switch-label">
              {label}
            </span>
          )}
          {description && (
            <span id={descId} className="av-ui-switch-desc">
              {description}
            </span>
          )}
        </div>
      )}
    </div>
  );
}

/* -------------------------------------------------------------------------- */
/* 7. AgentCheckbox                                                           */
/* -------------------------------------------------------------------------- */

export interface AgentCheckboxProps {
  checked: boolean;
  indeterminate?: boolean;
  onChange: (checked: boolean) => void;
  label?: string;
  description?: string;
  disabled?: boolean;
  id?: string;
  className?: string;
}

export function AgentCheckbox({
  checked,
  indeterminate = false,
  onChange,
  label,
  description,
  disabled = false,
  id: providedId,
  className,
}: AgentCheckboxProps) {
  const autoId = useId();
  const id = providedId ?? autoId;
  const inputRef = useRef<HTMLInputElement | null>(null);

  useEffect(() => {
    if (inputRef.current) {
      inputRef.current.indeterminate = indeterminate;
    }
  }, [indeterminate]);

  return (
    <label
      htmlFor={id}
      className={cx("av-ui-checkbox-row", className)}
      data-disabled={disabled ? "true" : undefined}
    >
      <span className="av-ui-checkbox-wrap">
        <input
          ref={inputRef}
          id={id}
          type="checkbox"
          checked={checked}
          disabled={disabled}
          aria-checked={indeterminate ? "mixed" : checked}
          className="av-ui-checkbox-input"
          onChange={(e) => onChange(e.target.checked)}
        />
        <span
          className="av-ui-checkbox-box"
          data-checked={checked || indeterminate ? "true" : "false"}
          aria-hidden="true"
        >
          {indeterminate ? (
            <svg width="10" height="10" viewBox="0 0 12 12" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round">
              <path d="M2.5 6h7" />
            </svg>
          ) : checked ? (
            <svg width="10" height="10" viewBox="0 0 12 12" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round">
              <path d="m2.2 6.2 2.6 2.6 5-5.2" />
            </svg>
          ) : null}
        </span>
      </span>
      {(label || description) && (
        <span className="av-ui-checkbox-copy">
          {label && <span className="av-ui-checkbox-label">{label}</span>}
          {description && <span className="av-ui-checkbox-desc">{description}</span>}
        </span>
      )}
    </label>
  );
}

/* -------------------------------------------------------------------------- */
/* 8. AgentRadioGroup                                                         */
/* -------------------------------------------------------------------------- */

export interface AgentRadioOption<T extends string = string> {
  value: T;
  label: string;
  description?: string;
  badge?: string;
  icon?: ReactNode;
  disabled?: boolean;
}

export interface AgentRadioGroupProps<T extends string = string> {
  value: T;
  options: readonly AgentRadioOption<T>[];
  onChange: (value: T) => void;
  label?: string;
  layout?: "cards" | "list" | "inline";
  disabled?: boolean;
  className?: string;
}

export function AgentRadioGroup<T extends string = string>({
  value,
  options,
  onChange,
  label,
  layout = "cards",
  disabled = false,
  className,
}: AgentRadioGroupProps<T>) {
  const labelId = useId();
  const itemRefs = useRef<(HTMLButtonElement | null)[]>([]);

  const enabledIndices = useMemo(
    () =>
      options
        .map((opt, idx) => (!disabled && !opt.disabled ? idx : -1))
        .filter((idx) => idx >= 0),
    [options, disabled],
  );

  const selectedIndex = options.findIndex((o) => o.value === value);
  const tabStopIndex = enabledIndices.includes(selectedIndex)
    ? selectedIndex
    : enabledIndices[0];

  const handleKeyDown = (event: KeyboardEvent<HTMLButtonElement>, currentIndex: number) => {
    if (enabledIndices.length === 0) return;
    const pos = enabledIndices.indexOf(currentIndex);
    let nextPos = -1;
    if (event.key === "ArrowRight" || event.key === "ArrowDown") {
      event.preventDefault();
      nextPos = (pos + 1) % enabledIndices.length;
    } else if (event.key === "ArrowLeft" || event.key === "ArrowUp") {
      event.preventDefault();
      nextPos = (pos - 1 + enabledIndices.length) % enabledIndices.length;
    } else if (event.key === "Home") {
      event.preventDefault();
      nextPos = 0;
    } else if (event.key === "End") {
      event.preventDefault();
      nextPos = enabledIndices.length - 1;
    }
    if (nextPos >= 0) {
      const targetIndex = enabledIndices[nextPos];
      const nextOption = options[targetIndex];
      if (nextOption) {
        onChange(nextOption.value);
        itemRefs.current[targetIndex]?.focus();
      }
    }
  };

  return (
    <div
      className={cx("av-ui-radio-group", className)}
      role="radiogroup"
      aria-labelledby={label ? labelId : undefined}
      data-layout={layout}
    >
      {label && (
        <div id={labelId} className="av-ui-radio-group-label">
          {label}
        </div>
      )}
      <div className="av-ui-radio-options">
        {options.map((opt, idx) => {
          const isChecked = opt.value === value;
          const isDisabled = Boolean(disabled || opt.disabled);
          const tabIndex = !isDisabled && idx === tabStopIndex ? 0 : -1;
          return (
            <button
              key={opt.value}
              ref={(el) => {
                itemRefs.current[idx] = el;
              }}
              type="button"
              role="radio"
              aria-checked={isChecked}
              disabled={isDisabled}
              tabIndex={isDisabled ? -1 : tabIndex}
              data-checked={isChecked ? "true" : "false"}
              className="av-ui-radio-option"
              onClick={() => !isDisabled && onChange(opt.value)}
              onKeyDown={(e) => handleKeyDown(e, idx)}
            >
              <span className="av-ui-radio-dot" aria-hidden="true" />
              {opt.icon && (
                <span className="av-ui-radio-icon" aria-hidden="true">
                  {opt.icon}
                </span>
              )}
              <span className="av-ui-radio-copy">
                <span className="av-ui-radio-title">
                  <span>{opt.label}</span>
                  {opt.badge && <span className="av-ui-radio-badge">{opt.badge}</span>}
                </span>
                {opt.description && (
                  <span className="av-ui-radio-desc">{opt.description}</span>
                )}
              </span>
            </button>
          );
        })}
      </div>
    </div>
  );
}

/* -------------------------------------------------------------------------- */
/* 9. AgentSlider (WebView2 / Chromium Interactive Drag Guardrail Compliant)  */
/* -------------------------------------------------------------------------- */

export interface AgentSliderProps {
  value: number;
  onChange: (value: number) => void;
  min?: number;
  max?: number;
  step?: number;
  label?: string;
  unit?: string;
  formatValue?: (value: number) => string;
  showValue?: boolean;
  disabled?: boolean;
  id?: string;
  className?: string;
}

/**
 * Accessible range slider engineered with WebView2 / Chromium continuous drag
 * stepping: binds onInput + onChange AND pointer-coordinate stepping via
 * getBoundingClientRect() while primary button is held so human drags and
 * synthetic CDP/WebView2 drags update smoothly and deterministically.
 */
export function AgentSlider({
  value,
  onChange,
  min = 0,
  max = 100,
  step = 1,
  label,
  unit = "",
  formatValue,
  showValue = true,
  disabled = false,
  id: providedId,
  className,
}: AgentSliderProps) {
  const autoId = useId();
  const id = providedId ?? autoId;
  const trackRef = useRef<HTMLDivElement | null>(null);
  const draggingRef = useRef(false);

  const safeValue = snapToStep(value, min, max, step);
  const span = max - min || 1;
  const pct = clamp(((safeValue - min) / span) * 100, 0, 100);
  const formatted = formatValue ? formatValue(safeValue) : `${safeValue}${unit}`;

  const emitValue = useCallback(
    (raw: number) => {
      if (disabled) return;
      const next = snapToStep(raw, min, max, step);
      onChange(next);
    },
    [disabled, min, max, step, onChange],
  );

  const valueFromClientX = useCallback(
    (clientX: number): number | null => {
      const rect = trackRef.current?.getBoundingClientRect();
      if (!rect || rect.width <= 0) return null;
      const ratio = clamp((clientX - rect.left) / rect.width, 0, 1);
      return min + ratio * (max - min);
    },
    [min, max],
  );

  const handlePointerDown = (event: PointerEvent<HTMLDivElement>) => {
    if (disabled || event.button !== 0) return;
    draggingRef.current = true;
    event.currentTarget.setPointerCapture?.(event.pointerId);
    const next = valueFromClientX(event.clientX);
    if (next !== null) emitValue(next);
  };

  const handlePointerMove = (event: PointerEvent<HTMLDivElement>) => {
    if (disabled || !draggingRef.current) return;
    if (event.pointerType === "mouse" && (event.buttons & 1) === 0) {
      draggingRef.current = false;
      return;
    }
    const next = valueFromClientX(event.clientX);
    if (next !== null) emitValue(next);
  };

  const handlePointerUp = (event: PointerEvent<HTMLDivElement>) => {
    if (!draggingRef.current) return;
    draggingRef.current = false;
    try {
      event.currentTarget.releasePointerCapture?.(event.pointerId);
    } catch {
      // Ignore if pointer capture wasn't set
    }
  };

  const parseInputEvent = (rawStr: string) => {
    const parsed = Number.parseFloat(rawStr);
    if (Number.isFinite(parsed)) emitValue(parsed);
  };

  return (
    <div
      className={cx("av-ui-slider", className)}
      data-disabled={disabled ? "true" : undefined}
    >
      {(label || showValue) && (
        <div className="av-ui-slider-head">
          {label && (
            <label htmlFor={id} className="av-ui-slider-label">
              {label}
            </label>
          )}
          {showValue && (
            <output htmlFor={id} className="av-ui-slider-value">
              {formatted}
            </output>
          )}
        </div>
      )}
      <div
        ref={trackRef}
        className="av-ui-slider-track-wrap"
        onPointerDown={handlePointerDown}
        onPointerMove={handlePointerMove}
        onPointerUp={handlePointerUp}
        onPointerCancel={handlePointerUp}
      >
        <div className="av-ui-slider-track" aria-hidden="true">
          <div className="av-ui-slider-fill" style={{ width: `${pct}%` }} />
          <div className="av-ui-slider-thumb" style={{ left: `${pct}%` }} />
        </div>
        <input
          id={id}
          type="range"
          min={min}
          max={max}
          step={step}
          value={safeValue}
          disabled={disabled}
          aria-label={label ?? "Slider"}
          aria-valuemin={min}
          aria-valuemax={max}
          aria-valuenow={safeValue}
          aria-valuetext={formatted}
          className="av-ui-slider-input"
          onInput={(e) => parseInputEvent((e.currentTarget as HTMLInputElement).value)}
          onChange={(e) => parseInputEvent(e.target.value)}
        />
      </div>
    </div>
  );
}

/* -------------------------------------------------------------------------- */
/* 10. AgentSelect                                                            */
/* -------------------------------------------------------------------------- */

export interface AgentSelectOption {
  value: string;
  label: string;
  description?: string;
  disabled?: boolean;
}

export interface AgentSelectProps {
  value: string;
  options: readonly AgentSelectOption[];
  onChange: (value: string) => void;
  label?: string;
  placeholder?: string;
  disabled?: boolean;
  className?: string;
}

export function AgentSelect({
  value,
  options,
  onChange,
  label,
  placeholder = "Select an option",
  disabled = false,
  className,
}: AgentSelectProps) {
  const [open, setOpen] = useState(false);
  const [activeIndex, setActiveIndex] = useState(0);
  const rootRef = useRef<HTMLDivElement | null>(null);
  const triggerRef = useRef<HTMLButtonElement | null>(null);
  const optionsRef = useRef(options);
  const valueRef = useRef(value);
  optionsRef.current = options;
  valueRef.current = value;
  const listId = useId();
  const labelId = useId();

  useOverlayOcclusion(open);

  const selected = options.find((o) => o.value === value);

  useEffect(() => {
    if (!open) return;
    const idx = Math.max(
      0,
      optionsRef.current.findIndex((o) => o.value === valueRef.current && !o.disabled),
    );
    setActiveIndex(idx);

    const onDocPointer = (event: MouseEvent) => {
      if (rootRef.current && !rootRef.current.contains(event.target as Node)) {
        setOpen(false);
      }
    };
    const onDocKey = (event: globalThis.KeyboardEvent) => {
      if (event.key === "Escape") {
        event.preventDefault();
        setOpen(false);
        triggerRef.current?.focus();
      }
    };
    document.addEventListener("mousedown", onDocPointer);
    document.addEventListener("keydown", onDocKey);
    return () => {
      document.removeEventListener("mousedown", onDocPointer);
      document.removeEventListener("keydown", onDocKey);
    };
  }, [open]);

  const moveActive = (delta: number) => {
    if (options.length === 0) return;
    let next = activeIndex;
    for (let step = 0; step < options.length; step++) {
      next = (next + delta + options.length) % options.length;
      if (!options[next]?.disabled) {
        setActiveIndex(next);
        return;
      }
    }
  };

  const handleKeyDown = (event: KeyboardEvent<HTMLButtonElement>) => {
    if (disabled) return;
    if (!open && (event.key === "ArrowDown" || event.key === "ArrowUp" || event.key === "Enter" || event.key === " ")) {
      event.preventDefault();
      setOpen(true);
      return;
    }
    if (!open) return;
    if (event.key === "ArrowDown") {
      event.preventDefault();
      moveActive(1);
    } else if (event.key === "ArrowUp") {
      event.preventDefault();
      moveActive(-1);
    } else if (event.key === "Home") {
      event.preventDefault();
      const first = options.findIndex((o) => !o.disabled);
      if (first >= 0) setActiveIndex(first);
    } else if (event.key === "End") {
      event.preventDefault();
      for (let i = options.length - 1; i >= 0; i--) {
        if (!options[i]?.disabled) {
          setActiveIndex(i);
          break;
        }
      }
    } else if (event.key === "Enter" || event.key === " ") {
      event.preventDefault();
      const item = options[activeIndex];
      if (item && !item.disabled) {
        onChange(item.value);
        setOpen(false);
        triggerRef.current?.focus();
      }
    }
  };

  return (
    <div
      ref={rootRef}
      className={cx("av-ui-select", className)}
      data-open={open ? "true" : "false"}
    >
      {label && (
        <span id={labelId} className="av-ui-field-label">
          {label}
        </span>
      )}
      <button
        ref={triggerRef}
        type="button"
        role="combobox"
        aria-expanded={open}
        aria-haspopup="listbox"
        aria-controls={listId}
        aria-labelledby={label ? labelId : undefined}
        disabled={disabled}
        className="av-ui-select-trigger"
        onClick={() => !disabled && setOpen((v) => !v)}
        onKeyDown={handleKeyDown}
      >
        <span className={cx("av-ui-select-value", !selected && "av-ui-select-placeholder")}>
          {selected ? selected.label : placeholder}
        </span>
        <svg className="av-ui-select-chevron" width="14" height="14" viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
          <path d="m4 6 4 4 4-4" />
        </svg>
      </button>

      {open && (
        <div
          id={listId}
          role="listbox"
          aria-labelledby={label ? labelId : undefined}
          className="av-ui-select-menu"
        >
          {options.map((opt, idx) => {
            const isSelected = opt.value === value;
            const isHighlighted = idx === activeIndex;
            return (
              <button
                key={opt.value}
                type="button"
                role="option"
                aria-selected={isSelected}
                disabled={opt.disabled}
                data-selected={isSelected ? "true" : undefined}
                data-highlighted={isHighlighted ? "true" : undefined}
                className="av-ui-select-option"
                onMouseEnter={() => !opt.disabled && setActiveIndex(idx)}
                onClick={() => {
                  if (opt.disabled) return;
                  onChange(opt.value);
                  setOpen(false);
                  triggerRef.current?.focus();
                }}
              >
                <span className="av-ui-select-option-copy">
                  <span className="av-ui-select-option-label">{opt.label}</span>
                  {opt.description && (
                    <span className="av-ui-select-option-desc">{opt.description}</span>
                  )}
                </span>
                {isSelected && (
                  <svg width="14" height="14" viewBox="0 0 14 14" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                    <path d="m2.5 7.2 3 3 6-6.2" />
                  </svg>
                )}
              </button>
            );
          })}
        </div>
      )}
    </div>
  );
}

/* -------------------------------------------------------------------------- */
/* 11. AgentProgressBar                                                       */
/* -------------------------------------------------------------------------- */

export interface AgentProgressBarProps {
  value?: number;
  max?: number;
  indeterminate?: boolean;
  label?: string;
  showValue?: boolean;
  tone?: AgentBadgeTone;
  size?: "sm" | "md";
  className?: string;
}

export function AgentProgressBar({
  value = 0,
  max = 100,
  indeterminate = false,
  label,
  showValue = false,
  tone = "accent",
  size = "md",
  className,
}: AgentProgressBarProps) {
  const safeMax = max > 0 ? max : 100;
  const pct = clamp((value / safeMax) * 100, 0, 100);

  return (
    <div
      className={cx("av-ui-progress", className)}
      data-tone={tone}
      data-size={size}
      data-indeterminate={indeterminate ? "true" : undefined}
    >
      {(label || showValue) && (
        <div className="av-ui-progress-head">
          {label && <span className="av-ui-progress-label">{label}</span>}
          {showValue && !indeterminate && (
            <span className="av-ui-progress-pct">{Math.round(pct)}%</span>
          )}
        </div>
      )}
      <div
        role="progressbar"
        aria-label={label ?? "Progress"}
        aria-valuemin={0}
        aria-valuemax={safeMax}
        aria-valuenow={indeterminate ? undefined : Math.round(clamp(value, 0, safeMax))}
        className="av-ui-progress-track"
      >
        <div
          className="av-ui-progress-bar"
          style={indeterminate ? undefined : { width: `${pct}%` }}
        />
      </div>
    </div>
  );
}

/* -------------------------------------------------------------------------- */
/* 12. AgentSkeleton & AgentEmptyState                                        */
/* -------------------------------------------------------------------------- */

export interface AgentSkeletonProps {
  variant?: "text" | "rect" | "circle";
  width?: string | number;
  height?: string | number;
  lines?: number;
  className?: string;
}

export function AgentSkeleton({
  variant = "rect",
  width,
  height,
  lines = 1,
  className,
}: AgentSkeletonProps) {
  if (variant === "text" && lines > 1) {
    return (
      <div className={cx("av-ui-skeleton-stack", className)} aria-hidden="true">
        {Array.from({ length: lines }, (_, i) => (
          <span
            key={i}
            className="av-ui-skeleton"
            data-variant="text"
            style={{
              width: i === lines - 1 ? "72%" : (width ?? "100%"),
              height: height ?? "0.8rem",
            }}
          />
        ))}
      </div>
    );
  }

  const style: CSSProperties = {
    width: width ?? (variant === "circle" ? "2.25rem" : "100%"),
    height: height ?? (variant === "circle" ? "2.25rem" : variant === "text" ? "0.85rem" : "4rem"),
  };

  return (
    <span
      className={cx("av-ui-skeleton", className)}
      data-variant={variant}
      style={style}
      aria-hidden="true"
    />
  );
}

export interface AgentEmptyStateProps {
  icon?: ReactNode;
  title: string;
  description?: string;
  action?: ReactNode;
  secondaryAction?: ReactNode;
  compact?: boolean;
  className?: string;
}

export function AgentEmptyState({
  icon,
  title,
  description,
  action,
  secondaryAction,
  compact = false,
  className,
}: AgentEmptyStateProps) {
  return (
    <div
      className={cx("av-ui-empty", className)}
      data-compact={compact ? "true" : undefined}
    >
      {icon && (
        <div className="av-ui-empty-icon" aria-hidden="true">
          {icon}
        </div>
      )}
      <h3 className="av-ui-empty-title">{title}</h3>
      {description && <p className="av-ui-empty-desc">{description}</p>}
      {(action || secondaryAction) && (
        <div className="av-ui-empty-actions">
          {action}
          {secondaryAction}
        </div>
      )}
    </div>
  );
}

/* -------------------------------------------------------------------------- */
/* 13. AgentCard                                                              */
/* -------------------------------------------------------------------------- */

export interface AgentCardProps {
  title?: ReactNode;
  subtitle?: ReactNode;
  icon?: ReactNode;
  iconTone?: AgentBadgeTone;
  badge?: ReactNode;
  actions?: ReactNode;
  footer?: ReactNode;
  interactive?: boolean;
  selected?: boolean;
  onClick?: () => void;
  className?: string;
  children?: ReactNode;
}

export function AgentCard({
  title,
  subtitle,
  icon,
  iconTone = "accent",
  badge,
  actions,
  footer,
  interactive = false,
  selected = false,
  onClick,
  className,
  children,
}: AgentCardProps) {
  const isClickable = Boolean(onClick);
  const titleId = useId();

  return (
    <article
      data-interactive={interactive || isClickable ? "true" : undefined}
      data-selected={selected ? "true" : undefined}
      className={cx("av-ui-card", className)}
    >
      {isClickable && (
        <button
          type="button"
          className="av-ui-card-hit"
          aria-labelledby={title ? titleId : undefined}
          aria-label={title ? undefined : "Select card"}
          onClick={onClick}
        />
      )}
      {(icon || title || subtitle || badge || actions) && (
        <div className="av-ui-card-head">
          {icon && (
            <div className="av-ui-card-icon" data-tone={iconTone} aria-hidden="true">
              {icon}
            </div>
          )}
          <div className="av-ui-card-heading">
            <div className="av-ui-card-title-row">
              {title && (
                <h3 id={titleId} className="av-ui-card-title">
                  {title}
                </h3>
              )}
              {badge}
            </div>
            {subtitle && <p className="av-ui-card-subtitle">{subtitle}</p>}
          </div>
          {actions && <div className="av-ui-card-actions">{actions}</div>}
        </div>
      )}
      {children && <div className="av-ui-card-body">{children}</div>}
      {footer && <div className="av-ui-card-footer">{footer}</div>}
    </article>
  );
}
