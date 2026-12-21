import React from 'react';

interface LegalMarkdownProps {
  content: string;
  className?: string;
}

function sanitizeClientLegalMarkdown(rawText: string): string {
  if (!rawText) return '';
  let res = rawText.normalize('NFC').replace(/\r\n/g, '\n');

  const convertLatexSegment = (seg: string): string =>
    seg
      .replace(/\\text\{([^}]*)\}/g, '**$1**')
      .replace(/\\textbf\{([^}]*)\}/g, '**$1**')
      .replace(/\\textit\{([^}]*)\}/g, '*$1*')
      .replace(/\\longrightarrow|\\rightarrow|\\to\b/g, ' → ')
      .replace(/\\Longrightarrow|\\Rightarrow/g, ' ⇒ ')
      .replace(/\\longleftrightarrow|\\leftrightarrow/g, ' ↔ ')
      .replace(/\\geq\b|\\ge\b/g, ' ≥ ')
      .replace(/\\leq\b|\\le\b/g, ' ≤ ')
      .replace(/\\neq\b|\\ne\b/g, ' ≠ ')
      .replace(/\\times\b/g, ' × ')
      .replace(/\\frac\{([^}]+)\}\{([^}]+)\}/g, '$1/$2')
      .replace(/\\[;,!:]|\\quad|\\qquad/g, ' ')
      .replace(/[ \t]{2,}/g, ' ')
      .trim();

  res = res.replace(/\$\$([\s\S]*?)\$\$/g, (_, inner) => {
    const cleaned = convertLatexSegment(String(inner || ''));
    return cleaned ? `> ${cleaned}` : '';
  });
  res = res.replace(/\$([^$\n]{1,180})\$/g, (full, inner) => {
    if (/\\(?:text|textbf|textit|longrightarrow|rightarrow|Longrightarrow|Rightarrow|leftrightarrow|geq|leq|neq|times|frac|to)\b/.test(inner)) {
      return convertLatexSegment(String(inner));
    }
    return full;
  });
  if (/\\(?:text\{|longrightarrow|rightarrow|Rightarrow)/.test(res)) {
    res = convertLatexSegment(res);
  }

  return res
    .replace(/\s*\(nêu rõ Tên luật,\s*Điều,\s*Khoản\)/gi, '')
    .replace(/\|\s*Trạng thái:\s*con_hieu_luc/gi, '')
    .replace(/\|\s*Rerank Score:\s*[\d.]+/gi, '');
}

function renderInline(text: string): React.ReactNode {
  const subLines = text.split(/<br\s*\/?>/gi);
  return subLines.map((sub, sIdx) => {
    const parts = sub.split(/(\*\*[^*]+\*\*|`[^`]+`|\*[^*]+\*)/g);
    return (
      <React.Fragment key={sIdx}>
        {sIdx > 0 && <br />}
        {parts.map((part, i) => {
          if (part.startsWith('**') && part.endsWith('**') && part.length > 4) {
            return (
              <strong key={i} className="font-semibold text-slate-900 dark:text-white">
                {part.slice(2, -2)}
              </strong>
            );
          }
          if (part.startsWith('`') && part.endsWith('`') && part.length > 2) {
            return (
              <code
                key={i}
                className="px-1.5 py-0.5 rounded bg-slate-100 dark:bg-slate-800 text-xs font-mono text-blue-700 dark:text-blue-300 border border-slate-200 dark:border-slate-700"
              >
                {part.slice(1, -1)}
              </code>
            );
          }
          if (part.startsWith('*') && part.endsWith('*') && part.length > 2) {
            return (
              <em key={i} className="italic text-slate-700 dark:text-slate-300">
                {part.slice(1, -1)}
              </em>
            );
          }
          return part;
        })}
      </React.Fragment>
    );
  });
}

function renderTableBlock(rows: string[], key: string): React.ReactNode {
  const parsed = rows
    .map((r) =>
      r
        .trim()
        .replace(/^\||\|$/g, '')
        .split('|')
        .map((c) => c.trim())
    )
    .filter((cols) => cols.length > 0 && !cols.every((c) => /^[-:\s]+$/.test(c)));

  if (parsed.length === 0) return null;
  const header = parsed[0];
  const body = parsed.slice(1);

  return (
    <div key={key} className="my-3 overflow-x-auto rounded-xl border border-slate-200 dark:border-slate-800">
      <table className="w-full text-left border-collapse text-xs sm:text-sm">
        <thead>
          <tr className="bg-slate-50 dark:bg-slate-800/80 border-b border-slate-200 dark:border-slate-800 text-slate-900 dark:text-white">
            {header.map((col, idx) => (
              <th key={idx} className="py-2.5 px-3.5 font-semibold">
                {renderInline(col)}
              </th>
            ))}
          </tr>
        </thead>
        <tbody className="divide-y divide-slate-200 dark:divide-slate-800">
          {body.map((row, rIdx) => (
            <tr key={rIdx} className="bg-white dark:bg-slate-900">
              {row.map((cell, cIdx) => (
                <td key={cIdx} className="py-2.5 px-3.5 text-slate-700 dark:text-slate-300 align-top leading-relaxed">
                  {renderInline(cell)}
                </td>
              ))}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

/**
 * Bộ hiển thị Markdown Pháp lý chuẩn Unicode NFC tiếng Việt
 * Xử lý triệt để lỗi vỡ dấu tổ hợp (KÊ´T, Điê`u, să´t) và định dạng rõ ###, **in đậm**, danh sách & bảng.
 */
export const LegalMarkdown: React.FC<LegalMarkdownProps> = ({ content, className = '' }) => {
  const normalized = sanitizeClientLegalMarkdown(content || '');
  const lines = normalized.split('\n');
  const elements: React.ReactNode[] = [];
  let tableBuffer: string[] = [];

  const flushTable = (idx: number) => {
    if (tableBuffer.length > 0) {
      elements.push(renderTableBlock(tableBuffer, `tbl-${idx}`));
      tableBuffer = [];
    }
  };

  lines.forEach((rawLine, idx) => {
    const trimmed = rawLine.trim();

    if (trimmed.startsWith('|')) {
      tableBuffer.push(trimmed);
      return;
    }
    flushTable(idx);

    if (!trimmed) return;

    if (/^---+$/.test(trimmed)) {
      elements.push(<hr key={idx} className="my-3 border-slate-200 dark:border-slate-800" />);
      return;
    }

    // Trích dẫn / Sơ đồ hiệu lực (> ...)
    if (trimmed.startsWith('>')) {
      const quoteBody = trimmed.replace(/^>\s*/, '');
      elements.push(
        <div
          key={idx}
          className="my-2.5 px-4 py-3 rounded-xl bg-blue-50/70 dark:bg-blue-950/30 border-l-4 border-blue-700 dark:border-blue-400 text-slate-800 dark:text-slate-200 leading-relaxed"
        >
          {renderInline(quoteBody)}
        </div>
      );
      return;
    }

    // Tiêu đề Markdown (#, ##, ###, ####, #####, ######)
    const headingMatch = trimmed.match(/^(#{1,6})\s+(.*)$/);
    if (headingMatch) {
      const level = headingMatch[1].length;
      const titleText = headingMatch[2].replace(/\*\*/g, '').trim();
      if (level >= 4) {
        elements.push(
          <h5
            key={idx}
            className="mt-3.5 mb-1.5 text-sm font-bold text-blue-800 dark:text-blue-300 flex items-center gap-2"
          >
            <span className="w-1.5 h-1.5 rounded-full bg-blue-700 dark:bg-blue-400 shrink-0" />
            <span>{renderInline(titleText)}</span>
          </h5>
        );
      } else {
        elements.push(
          <div
            key={idx}
            className="pt-3 pb-1.5 mt-4 first:mt-0 border-b border-slate-200 dark:border-slate-800 flex items-center gap-2"
          >
            <span className="w-1.5 h-4 rounded-full bg-blue-700 dark:bg-blue-400 shrink-0" />
            <h4 className="text-sm sm:text-base font-bold text-slate-900 dark:text-white tracking-tight">
              {renderInline(titleText)}
            </h4>
          </div>
        );
      }
      return;
    }

    // Mục đánh số (1. ..., 2. ...)
    const numMatch = trimmed.match(/^(\d+)[.)]\s+(.*)$/);
    if (numMatch) {
      elements.push(
        <div key={idx} className="flex items-start gap-2.5 mt-2.5">
          <span className="w-6 h-6 rounded-lg bg-blue-50 dark:bg-blue-950/60 text-blue-700 dark:text-blue-300 border border-blue-200 dark:border-blue-800 font-mono text-xs font-bold flex items-center justify-center shrink-0 mt-0.5">
            {numMatch[1]}
          </span>
          <div className="flex-1 text-slate-800 dark:text-slate-200 leading-relaxed">
            {renderInline(numMatch[2])}
          </div>
        </div>
      );
      return;
    }

    // Gạch đầu dòng (- ..., • ..., * ...)
    const bulletMatch = trimmed.match(/^[-•*+]\s+(.*)$/);
    if (bulletMatch) {
      elements.push(
        <div key={idx} className="flex items-start gap-2.5 pl-3 sm:pl-5 mt-1.5">
          <span className="w-1.5 h-1.5 rounded-full bg-slate-400 dark:bg-slate-500 shrink-0 mt-2" />
          <div className="flex-1 text-slate-700 dark:text-slate-300 leading-relaxed">
            {renderInline(bulletMatch[1])}
          </div>
        </div>
      );
      return;
    }

    elements.push(
      <p key={idx} className="text-slate-800 dark:text-slate-200 leading-relaxed mt-2 first:mt-0">
        {renderInline(trimmed)}
      </p>
    );
  });

  flushTable(lines.length);

  return <div className={`font-sans text-sm space-y-1 ${className}`}>{elements}</div>;
};
