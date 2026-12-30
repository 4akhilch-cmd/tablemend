/** @file Manages the in-place number conversion preview and post-convert settle animation. */
import { useCallback, useEffect, useRef, useState } from 'react';
import { conversionCommand, planNumberConversion } from '../core/conversion';
import type { Command, ConversionPlan, Table } from '../core/types';

const ANIMATION_TOTAL_MS = 450;

/** State and actions for previewing and confirming a text-to-number conversion. */
export interface PreviewController {
  readonly plan: ConversionPlan | null;
  readonly convertingFieldId: string | null;
  readonly minutesAsHours: boolean;
  readonly setMinutesAsHours: (enabled: boolean) => void;
  readonly startPreview: (fieldId: string) => void;
  readonly cancelPreview: () => void;
  readonly confirmConvert: () => void;
}

/** Options for usePreview. */
export interface UsePreviewOptions {
  readonly table: Table;
  readonly isPhone: boolean;
  readonly run: (command: Command) => void;
  readonly onConverted: (message: string) => void;
}

function useConvertingFlash(): {
  readonly convertingFieldId: string | null;
  readonly triggerFlash: (fieldId: string) => void;
} {
  const [convertingFieldId, setConvertingFieldId] = useState<string | null>(null);
  const timerRef = useRef<number | null>(null);
  useEffect(
    () => () => {
      if (timerRef.current !== null) window.clearTimeout(timerRef.current);
    },
    [],
  );
  const triggerFlash = useCallback((fieldId: string) => {
    setConvertingFieldId(fieldId);
    if (timerRef.current !== null) window.clearTimeout(timerRef.current);
    timerRef.current = window.setTimeout(() => {
      setConvertingFieldId(null);
    }, ANIMATION_TOTAL_MS);
  }, []);
  return { convertingFieldId, triggerFlash };
}

/** Computes a conversion plan on demand and runs the conversion command with animation state. */
export function usePreview(options: UsePreviewOptions): PreviewController {
  const { table, isPhone, run, onConverted } = options;
  const [previewFieldId, setPreviewFieldId] = useState<string | null>(null);
  const [minutesAsHours, setMinutesAsHours] = useState(true);
  const { convertingFieldId, triggerFlash } = useConvertingFlash();

  const targetField = previewFieldId
    ? table.fields.find((f) => f.id === previewFieldId && f.type === 'text')
    : undefined;
  const plan = targetField ? planNumberConversion(table, targetField.id, { minutesAsHours }) : null;

  const startPreview = useCallback((fieldId: string) => {
    setMinutesAsHours(true);
    setPreviewFieldId(fieldId);
  }, []);
  const cancelPreview = useCallback(() => {
    setPreviewFieldId(null);
  }, []);
  const confirmConvert = useCallback(() => {
    if (!plan) return;
    setPreviewFieldId(null);
    run(conversionCommand(table, plan));
    triggerFlash(plan.fieldId);
    const msg = isPhone
      ? 'Column is now numbers. Undo brings the text back.'
      : 'Column is now numbers. Ctrl+Z brings the text back.';
    onConverted(msg);
  }, [isPhone, onConverted, plan, run, table, triggerFlash]);

  return {
    plan,
    convertingFieldId,
    minutesAsHours,
    setMinutesAsHours,
    startPreview,
    cancelPreview,
    confirmConvert,
  };
}
