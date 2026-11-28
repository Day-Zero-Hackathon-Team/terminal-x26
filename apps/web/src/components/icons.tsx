import type { SVGProps } from "react";

const base = (d: React.ReactNode) =>
  function Icon(props: SVGProps<SVGSVGElement>) {
    return (
      <svg viewBox="0 0 24 24" width="1.25em" height="1.25em" fill="none" stroke="currentColor" strokeWidth={1.8}
        strokeLinecap="round" strokeLinejoin="round" aria-hidden="true" {...props}>
        {d}
      </svg>
    );
  };

export const MicIcon = base(<><rect x="9" y="3" width="6" height="11" rx="3" /><path d="M5 11a7 7 0 0014 0M12 18v3" /></>);
export const DocIcon = base(<><path d="M6 2.5h8.5L19 7v14.5H6V2.5z" /><path d="M9 12h7M9 16h5" /></>);
export const AlertIcon = base(<><path d="M12 3l10 18H2L12 3z" /><path d="M12 10v4M12 17.5v.5" /></>);
export const CheckIcon = base(<path d="M5 12.5l4.5 4.5L19 7.5" />);
export const ClockIcon = base(<><circle cx="12" cy="12" r="9" /><path d="M12 7v5l3 2" /></>);
export const PhoneIcon = base(<path d="M5 4h4l2 5-2.5 1.5a11 11 0 005 5L15 13l5 2v4a1 1 0 01-1 1A16 16 0 014 5a1 1 0 011-1z" />);
export const PillIcon = base(<><path d="M10.5 3.5a5 5 0 017 7l-7 7a5 5 0 01-7-7l7-7z" /><path d="M7 7l7 7" /></>);
export const SpeakerIcon = base(<><path d="M4 9v6h4l5 4V5L8 9H4z" /><path d="M16 8.5a5 5 0 010 7" /></>);
export const ChatIcon = base(<><path d="M4 6.5A2.5 2.5 0 016.5 4h11A2.5 2.5 0 0120 6.5v8a2.5 2.5 0 01-2.5 2.5H10l-4.5 3.5V17H6.5A2.5 2.5 0 014 14.5v-8z" /><path d="M8.5 9h7M8.5 12.5h4.5" /></>);
export const HeartIcon = base(<path d="M12 20s-7.5-4.6-7.5-10.2A4.3 4.3 0 0112 7.2a4.3 4.3 0 017.5 2.6C19.5 15.4 12 20 12 20z" />);
export const ScaleIcon = base(<><rect x="3.5" y="3.5" width="17" height="17" rx="4" /><path d="M8.5 10.5a3.5 3.5 0 017 0" /><path d="M12 10.5l1.6-1.8" /></>);
export const BowlIcon = base(<><path d="M3.5 11.5h17a8.5 8.5 0 01-17 0z" /><path d="M9 8c0-1.2 1.2-1.6 1.2-2.8M13.5 8c0-1.2 1.2-1.6 1.2-2.8" /></>);
export const WalkIcon = base(<><circle cx="13.5" cy="4.5" r="1.6" /><path d="M13 8l-2.2 5.2 3.2 3V21M10.8 13.2L8.5 21M12.5 8.4L9 10v3M13 8l2.3 3.3 2.7.7" /></>);
export const DropIcon = base(<path d="M12 3.2s6.2 6.6 6.2 11.1a6.2 6.2 0 01-12.4 0C5.8 9.8 12 3.2 12 3.2z" />);
export const CloseIcon = base(<path d="M6 6l12 12M18 6L6 18" />);
export const ChevronIcon = base(<path d="M9 6l6 6-6 6" />);
export const StopIcon = base(<><circle cx="12" cy="12" r="9" /><path d="M6 18L18 6" /></>);
export const HomeIcon = base(<><path d="M4 11l8-7 8 7v9H4v-9z" /><path d="M10 20v-5h4v5" /></>);
export const CalendarIcon = base(<><rect x="3.5" y="5" width="17" height="15" rx="3" /><path d="M3.5 10h17M8 3v4M16 3v4" /></>);
export const UploadIcon = base(<><path d="M12 16V4M7 9l5-5 5 5" /><path d="M4 16v4h16v-4" /></>);

export function HaloMark({ className = "" }: { className?: string }) {
  return (
    <svg viewBox="0 0 200 140" className={className} aria-hidden="true" fill="none">
      <path d="M150 30 C120 8 40 10 22 50 C5 90 60 128 120 120 C175 112 196 70 170 40 C155 22 120 14 92 19"
        stroke="currentColor" strokeWidth="14" strokeLinecap="round" />
    </svg>
  );
}

/** VoiceOS wordmark (sponsor credit): inverted triangle "v", "oice", solid-dot "o", "s". Scales with font size. */
export function VoiceOSMark({ className = "" }: { className?: string }) {
  return (
    <span role="img" aria-label="VoiceOS" className={`inline-flex items-center font-sans font-bold lowercase leading-none tracking-[-0.03em] ${className}`}>
      <svg viewBox="0 0 100 90" className="mr-[0.04em] h-[0.72em] w-[0.8em]" aria-hidden="true">
        <path d="M10 8h80a8 8 0 016.9 12L56.9 82a8 8 0 01-13.8 0L3.1 20A8 8 0 0110 8z" fill="currentColor" />
      </svg>
      <span aria-hidden="true">oice</span>
      <svg viewBox="0 0 100 100" className="mx-[0.03em] h-[0.74em] w-[0.74em]" aria-hidden="true">
        <circle cx="50" cy="50" r="50" fill="currentColor" />
      </svg>
      <span aria-hidden="true">s</span>
    </span>
  );
}
