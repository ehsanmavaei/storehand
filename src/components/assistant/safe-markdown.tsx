import type { ReactNode } from "react";

function renderInline(text: string, keyPrefix: string): ReactNode[] {
  const withoutImages = text.replace(/!\[[^\]]*]\([^)]*\)/g, "");
  const nodes: ReactNode[] = [];
  const pattern = /(\*\*[^*]+\*\*|\*[^*]+\*|`[^`]+`|\[[^\]]+]\([^)]+\))/g;
  let lastIndex = 0;
  let match: RegExpExecArray | null;
  let index = 0;

  while ((match = pattern.exec(withoutImages)) !== null) {
    if (match.index > lastIndex) {
      nodes.push(withoutImages.slice(lastIndex, match.index));
    }
    const token = match[0];
    const key = `${keyPrefix}-${index}`;
    index += 1;
    if (token.startsWith("**")) {
      nodes.push(<strong key={key}>{token.slice(2, -2)}</strong>);
    } else if (token.startsWith("*")) {
      nodes.push(<em key={key}>{token.slice(1, -1)}</em>);
    } else if (token.startsWith("`")) {
      nodes.push(
        <code key={key} className="rounded bg-muted px-1 py-0.5 text-sm">
          {token.slice(1, -1)}
        </code>,
      );
    } else {
      const label = token.slice(1, token.indexOf("]"));
      nodes.push(<span key={key}>{label}</span>);
    }
    lastIndex = match.index + token.length;
  }

  if (lastIndex < withoutImages.length) {
    nodes.push(withoutImages.slice(lastIndex));
  }

  return nodes;
}

export function SafeMarkdown({ text }: { text: string }) {
  const blocks = text.split(/\n{2,}/);

  return (
    <div className="space-y-3 text-base leading-6 text-foreground">
      {blocks.map((block, blockIndex) => {
        const lines = block.split("\n");
        const isList = lines.every(
          (line) => line.trim() === "" || /^[-*]\s+/.test(line.trim()),
        );

        if (isList) {
          return (
            <ul key={blockIndex} className="list-disc space-y-1 pl-5">
              {lines
                .filter((line) => line.trim())
                .map((line, lineIndex) => (
                  <li key={lineIndex}>
                    {renderInline(line.replace(/^[-*]\s+/, ""), `${blockIndex}-${lineIndex}`)}
                  </li>
                ))}
            </ul>
          );
        }

        return (
          <p key={blockIndex} className="whitespace-pre-wrap">
            {renderInline(block, String(blockIndex))}
          </p>
        );
      })}
    </div>
  );
}
