import { useState } from 'react';
import { Button } from '../../../components/ui/Button';
import { Dialog } from '../../../components/ui/Dialog';
import { Select, Textarea } from '../../../components/ui/FormControls';
import type { AnyAlgorithmModule, Options, ParseError } from '../types';
import styles from './Panels.module.css';

export interface InputDialogProps {
  open: boolean;
  module: AnyAlgorithmModule;
  text: string;
  options: Options;
  onApply: (text: string, options: Options) => void;
  onClose: () => void;
}

export function InputDialog({ open, module, text, options, onApply, onClose }: InputDialogProps) {
  const [draft, setDraft] = useState(text);
  const [draftOptions, setDraftOptions] = useState<Options>(options);
  const [errors, setErrors] = useState<ParseError[]>([]);
  const [fix, setFix] = useState<{ label: string; text: string } | null>(null);
  const [wasOpen, setWasOpen] = useState(open);

  // Re-seed the draft each time the dialog opens (adjust state during render).
  if (open !== wasOpen) {
    setWasOpen(open);
    if (open) {
      setDraft(text);
      setDraftOptions(options);
      setErrors([]);
      setFix(null);
    }
  }

  const apply = () => {
    const result = module.parse(draft, draftOptions);
    if ('errors' in result) {
      setErrors(result.errors);
      setFix(result.fix ?? null);
      return;
    }
    setErrors([]);
    setFix(null);
    onApply(draft, draftOptions);
  };

  return (
    <Dialog
      open={open}
      wide
      title="Custom input"
      onClose={onClose}
      footer={
        <>
          <Button variant="secondary" onClick={onClose}>Cancel</Button>
          <Button onClick={apply}>Apply</Button>
        </>
      }
    >
      <div className={styles.dialogBody}>
        <p className={styles.format}>{module.inputFormat}</p>
        {module.options.map((spec) => (
          <label key={spec.key} className={styles.optionRow}>
            <span>{spec.label}</span>
            <Select
              aria-label={spec.label}
              value={draftOptions[spec.key] ?? spec.defaultValue}
              onChange={(e) => setDraftOptions({ ...draftOptions, [spec.key]: e.target.value })}
            >
              {spec.choices.map((c) => <option key={c.value} value={c.value}>{c.label}</option>)}
            </Select>
          </label>
        ))}
        <Textarea
          aria-label="Input"
          className={styles.inputArea}
          rows={10}
          spellCheck={false}
          value={draft}
          onChange={(e) => setDraft(e.target.value)}
        />
        {errors.length > 0 && (
          <ul className={styles.errors} role="alert">
            {errors.map((err, i) => (
              <li key={i}>{err.line > 0 ? `Line ${err.line}: ${err.message}` : err.message}</li>
            ))}
          </ul>
        )}
        {fix && (
          <Button
            variant="neutral"
            size="compact"
            onClick={() => {
              setDraft(fix.text);
              setErrors([]);
              setFix(null);
            }}
          >
            {fix.label}
          </Button>
        )}
      </div>
    </Dialog>
  );
}
