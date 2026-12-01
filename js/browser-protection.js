(() => {
  document.addEventListener('contextmenu', event => event.preventDefault());

  document.addEventListener('keydown', event => {
    const key = event.key.toLowerCase();
    if (
      event.key === 'F12' ||
      (event.ctrlKey && event.shiftKey && ['i', 'j', 'c'].includes(key)) ||
      (event.ctrlKey && ['u', 's', 'p'].includes(key)) ||
      (event.metaKey && event.altKey && ['i', 'j', 'c'].includes(key))
    ) {
      event.preventDefault();
      event.stopPropagation();
    }
  });
})();
