import { Fragment, type ReactNode } from 'react';

// EVT-002: descriptions are stored as plain text and turned into React elements here, never into HTML, so nothing a
// host types can run as script. Only http(s) links become anchors; everything else, markup included, stays text.
const LINK = /\bhttps?:\/\/[^\s<>"]+[^\s<>".,;:!?)\]'’”]/g;

function linkify(line: string): ReactNode[] {
  const out: ReactNode[] = [];
  let last = 0;
  for (const m of line.matchAll(LINK)) {
    out.push(line.slice(last, m.index));
    out.push(
      <a key={m.index} href={m[0]} rel="noopener noreferrer nofollow ugc" target="_blank" className="break-all">
        {m[0]}
      </a>,
    );
    last = m.index + m[0].length;
  }
  out.push(line.slice(last));
  return out;
}

/** Paragraphs split on blank lines; consecutive lines starting with "- " or "* " become one list. */
export function RichText({ text }: { text: string }) {
  const blocks: ReactNode[] = [];
  let list: string[] = [];
  let para: string[] = [];
  const flush = () => {
    if (list.length)
      blocks.push(
        <ul key={blocks.length} className="ml-6 list-disc">
          {list.map((l, i) => (
            <li key={i}>{linkify(l)}</li>
          ))}
        </ul>,
      );
    if (para.length)
      blocks.push(
        <p key={blocks.length}>
          {para.map((l, i) => (
            <Fragment key={i}>
              {i > 0 && <br />}
              {linkify(l)}
            </Fragment>
          ))}
        </p>,
      );
    list = [];
    para = [];
  };
  for (const line of text.split('\n')) {
    const item = /^\s*[-*]\s+(.*)$/.exec(line);
    if (item) {
      if (para.length) flush();
      list.push(item[1]!);
    } else if (!line.trim()) flush();
    else {
      if (list.length) flush();
      para.push(line);
    }
  }
  flush();
  return <div className="grid gap-3 break-words">{blocks}</div>;
}
