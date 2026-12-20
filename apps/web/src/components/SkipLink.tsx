"use client";

/** Moves focus past the nav. It adds no history entry, because Next.js can't go Back through one it didn't create. */
export function SkipLink() {
  return (
    <a
      className="skip"
      href="#content"
      onClick={(e) => {
        const content = document.getElementById("content");
        if (!content) return;
        e.preventDefault();
        content.focus();
      }}
    >
      Skip to content
    </a>
  );
}
