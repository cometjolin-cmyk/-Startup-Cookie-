import type { CookieShapeId } from '../types/cookie';

interface ShapeIconProps {
  shape: CookieShapeId;
  className?: string;
}

export function ShapeIcon({ shape, className = 'w-7 h-7' }: ShapeIconProps) {
  if (shape === 'gingerbread') {
    return (
      <svg
        viewBox="0 0 36 36"
        fill="none"
        xmlns="http://www.w3.org/2000/svg"
        className={className}
        aria-hidden="true"
      >
        <path
          d="M18 4.5C15.1 4.5 13 6.6 13 9.2C13 10.6 13.7 11.8 14.7 12.6L9.2 13.1C7.6 13.2 6.5 14.5 6.7 16C6.9 17.4 8.2 18.3 9.7 18.1L13.5 17.7L13.3 22.8L10.4 28.6C9.7 30 10.3 31.6 11.7 32.1C13 32.6 14.5 32 15.1 30.7L17.4 25.9C17.7 25.4 18.3 25.4 18.6 25.9L20.9 30.7C21.5 32 23 32.6 24.3 32.1C25.7 31.6 26.3 30 25.6 28.6L22.7 22.8L22.5 17.7L26.3 18.1C27.8 18.3 29.1 17.4 29.3 16C29.5 14.5 28.4 13.2 26.8 13.1L21.3 12.6C22.3 11.8 23 10.6 23 9.2C23 6.6 20.9 4.5 18 4.5Z"
          fill="currentColor"
          fillOpacity="0.2"
          stroke="currentColor"
          strokeWidth="2.1"
          strokeLinejoin="round"
        />
      </svg>
    );
  }

  if (shape === 'tree') {
    return (
      <svg
        viewBox="0 0 36 36"
        fill="none"
        xmlns="http://www.w3.org/2000/svg"
        className={className}
        aria-hidden="true"
      >
        <path
          d="M18 4.2L24.5 12.4H21.2L26.8 19.6H22.8L28.5 26.6H20.8V31.5H15.2V26.6H7.5L13.2 19.6H9.2L14.8 12.4H11.5L18 4.2Z"
          fill="currentColor"
          fillOpacity="0.2"
          stroke="currentColor"
          strokeWidth="2.1"
          strokeLinejoin="round"
        />
      </svg>
    );
  }

  return (
    <svg
      viewBox="0 0 36 36"
      fill="none"
      xmlns="http://www.w3.org/2000/svg"
      className={className}
      aria-hidden="true"
    >
      <path
        d="M18 4.2L21.8 12.2L30.6 13.3L24.1 19.4L25.8 28.1L18 23.8L10.2 28.1L11.9 19.4L5.4 13.3L14.2 12.2L18 4.2Z"
        fill="currentColor"
        fillOpacity="0.2"
        stroke="currentColor"
        strokeWidth="2.1"
        strokeLinejoin="round"
      />
    </svg>
  );
}
