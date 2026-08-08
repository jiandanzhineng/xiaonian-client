<template>
  <svg
    class="xn-avatar"
    viewBox="0 0 64 64"
    preserveAspectRatio="xMidYMid meet"
    shape-rendering="geometricPrecision"
    aria-hidden="true"
    focusable="false"
  >
    <path class="xn-avatar__ear" data-feature="left-ear" d="M16 19 11 5c-.7-2 1.6-3.4 3.2-2.1L25 12Z" />
    <path class="xn-avatar__ear" data-feature="right-ear" d="m48 19 5-14c.7-2-1.6-3.4-3.2-2.1L39 12Z" />
    <path class="xn-avatar__ear-inner" d="m15 12-1.7-5.1 6.2 5.3Z" />
    <path class="xn-avatar__ear-inner" d="m49 12 1.7-5.1-6.2 5.3Z" />
    <path
      class="xn-avatar__face"
      d="M32 8.5c14.2 0 23 9.5 23 25.3C55 50 46.3 59 32 59S9 50 9 33.8C9 18 17.8 8.5 32 8.5Z"
    />
    <path
      class="xn-avatar__face-light"
      d="M13.4 32.8c0-13.3 7.2-20.5 18.6-20.5 8.2 0 14.1 3.6 17 10.4-3.6-4.5-8.9-6.8-15.8-6.8-11.4 0-18.4 6.5-19.8 18.8Z"
    />
    <path
      class="xn-avatar__hair"
      data-feature="hair"
      d="M11.2 27.3C12.8 14.8 20.5 7.5 32 7.5s19.2 7.3 20.8 19.8c-4.7-4-10-6-15.9-6-7.6 0-12.4 3.9-17.5 3.9-2.9 0-5.6-.7-8.2-2.2Z"
    />
    <path class="xn-avatar__hair-accent" d="M13.7 21.4C17.3 12.9 23.3 9 32 9c3 0 5.7.5 8.1 1.5-11.6.6-15.1 8.8-22.4 10.9-1.3.4-2.7.4-4 0Z" />
    <path class="xn-avatar__fringe" d="M20.2 20.7c4.4-2.5 8.3-2.8 11.8-.7-1 6.1-4.3 10-9.8 11.8 1-4.1.3-7.8-2-11.1Z" />
    <path class="xn-avatar__fringe xn-avatar__fringe--right" d="M43.8 20.7C39.4 18.2 35.5 18 32 20c1 6.1 4.3 10 9.8 11.8-1-4.1-.3-7.8 2-11.1Z" />
    <g class="xn-avatar__eye" data-feature="left-eye">
      <ellipse cx="23.5" cy="36" rx="3.3" ry="4.4" />
      <circle class="xn-avatar__eye-light" cx="22.5" cy="34.7" r=".85" />
    </g>
    <g class="xn-avatar__eye" data-feature="right-eye">
      <ellipse cx="40.5" cy="36" rx="3.3" ry="4.4" />
      <circle class="xn-avatar__eye-light" cx="39.5" cy="34.7" r=".85" />
    </g>
    <ellipse class="xn-avatar__cheek" data-feature="left-cheek" cx="16.7" cy="42.5" rx="4.3" ry="2" />
    <ellipse class="xn-avatar__cheek" data-feature="right-cheek" cx="47.3" cy="42.5" rx="4.3" ry="2" />
    <path class="xn-avatar__mouth" data-feature="mouth" d="M28.4 44.3c1 2.3 2.2 3.3 3.6 3.3s2.6-1 3.6-3.3" />
  </svg>
</template>
