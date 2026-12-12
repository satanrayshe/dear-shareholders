import type { ElementType } from "react";

/**
 * A heading whose words can be revealed one at a time. The heading keeps its
 * whole text as its accessible name; the split words are decoration.
 */
export function Words({ as: Tag = "h2", text, reveal, ...rest }: { as?: ElementType; text: string; reveal?: boolean; id?: string; className?: string }) {
  return (
    <Tag {...rest} aria-label={text} data-reveal={reveal ? "words" : undefined} className={`words ${rest.className ?? ""}`}>
      {text.split(" ").map((word, i) => (
        <span key={i} aria-hidden="true">
          <span className="w">
            <span>{word}</span>
          </span>
          {i < text.split(" ").length - 1 ? " " : ""}
        </span>
      ))}
    </Tag>
  );
}
