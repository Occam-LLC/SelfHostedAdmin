const paths = {
  overview: "M3 11 12 3l9 8M5 10v10h14V10",
  jobs: "M4 6h16M4 12h16M4 18h16",
  insights: "M5 20V10M12 20V4M19 20v-7",
  runners: "M4 4h16v6H4zM4 14h16v6H4zM8 7h.01M8 17h.01",
  machine: "M5 5h14v14H5zM9 9h6v6H9zM9 2v3M15 2v3M9 19v3M15 19v3M2 9h3M2 15h3M19 9h3M19 15h3",
  settings: "M4 7h10M18 7h2M4 17h2M10 17h10M14 5v4h4V5zM6 15v4h4v-4z",
  folder: "M3 20V5h6l2 3h8v3M3 20l3-9h16l-3 9z",
  panel: "M4 4h16v16H4zM9 4v16",
} as const;

interface IconProps {
  name: keyof typeof paths;
}

/** A line icon that takes the color of the surrounding text. */
export function Icon({ name }: IconProps) {
  return (
    <svg
      width="18"
      height="18"
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="2"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
    >
      <path d={paths[name]} />
    </svg>
  );
}
