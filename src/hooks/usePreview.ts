/** @file Manages the in-place number conversion preview and post-convert settle animation. */
import { useCallback, useEffect, useRef, useState } from 'react';
import { conversionCommand, planNumberConversion } from '../core/conversion';
import type { Command, ConversionPlan, Table } from '../core/types';

const ANIMATION_TOTAL_MS = 450;

/** State and actions for previewing and confirming a text-to-number conversion. */
export interface PreviewController {
  readonly plan: ConversionPlan | null;
  readonly convertingFieldId: string | null;
  readonly startPreview: (fieldId: string) => void;
  readonly cancelPreview: () => void;
  readonly confirmConvert: () => void;
}

/** Options for usePreview. */
export interface UsePreviewOptions {
  readonly table: Table;
  readonly run: (command: Command) => void;
  readonly onConverted: (message: string) => void;
}

/** Computes a conversion plan on demand and runs the conversion command with animation state. */
export function usePreview(options: UsePreviewOptions): PreviewController {
  const { table, run, onConverted } = options;
  const [previewFieldId, setPreviewFieldId] = useState<string | null>(null);
  const [convertingFieldId, setConvertingFieldId] = useState<string | null>(null);
  const timerRef = useRef<number | null>(null);

  useEffect(() => {
    return () => {
      if (timerRef.current !== null) window.clearTimeout(timerRef.current);
    };
  }, []);

  const targetField = previewFieldId
    ? table.fields.find((f) => f.id === previewFieldId && f.type === 'text')
    : undefined;
  const plan = targetField ? planNumberConversion(table, targetField.id) : null;

  const startPreview = useCallback((fieldId: string) => {
    setPreviewFieldId(fieldId);
  }, []);

  const cancelPreview = useCallback(() => {
    setPreviewFieldId(null);
  }, []);

  const confirmConvert = useCallback(() => {
    if (!plan) return;
    const cmd = conversionCommand(table, plan);
    const fieldId = plan.fieldId;
    setPreviewFieldId(null);
    run(cmd);
    setConvertingFieldId(fieldId);
    onConverted('Column is now numbers. Ctrl+Z brings the text back.');
    if (timerRef.current !== null) window.clearTimeout(timerRef.current);
    timerRef.current = window.setTimeout(() => {
      setConvertingFieldId(null);
    }, ANIMATION_TOTAL_MS);
  }, [onConverted, plan, run, table]);

  return { plan, convertingFieldId, startPreview, cancelPreview, confirmConvert };
}
