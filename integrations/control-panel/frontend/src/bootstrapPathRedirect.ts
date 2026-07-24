if (typeof window !== 'undefined' && !window.location.hash) {
  const pathname = window.location.pathname.replace(/\/+$/, '') || '/'
  if (pathname !== '/' && pathname !== '/index.html') {
    window.location.replace(`/#${pathname}${window.location.search || ''}`)
  }
}

export {}
