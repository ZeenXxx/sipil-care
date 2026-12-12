(() => {
  const urlInput = document.getElementById('scribdUrl');
  const pasteButton = document.getElementById('scribdPasteBtn');
  const openButton = document.getElementById('scribdOpenBtn');
  const status = document.getElementById('scribdStatus');

  if (!urlInput || !pasteButton || !openButton || !status) return;

  const setStatus = (message, state = '') => {
    status.textContent = message;
    status.dataset.state = state;
  };

  const parseScribdUrl = () => {
    let url;
    try {
      url = new URL(urlInput.value.trim());
    } catch {
      setStatus('Masukkan link Scribd yang valid, misalnya https://www.scribd.com/document/...', 'error');
      urlInput.focus();
      return null;
    }

    const hostname = url.hostname.toLowerCase();
    const isScribdHost = hostname === 'scribd.com' || hostname.endsWith('.scribd.com');
    if (url.protocol !== 'https:' || !isScribdHost || !/^\/(document|embeds)\//i.test(url.pathname)) {
      setStatus('Link harus berupa halaman dokumen Scribd dengan alamat https://www.scribd.com/document/...', 'error');
      urlInput.focus();
      return null;
    }

    return url;
  };

  pasteButton.addEventListener('click', async () => {
    if (!navigator.clipboard?.readText) {
      setStatus('Tempel link dengan menekan Ctrl+V atau tahan kolom lalu pilih Tempel.', 'error');
      urlInput.focus();
      return;
    }

    try {
      const copiedText = (await navigator.clipboard.readText()).trim();
      if (!copiedText) {
        setStatus('Clipboard kosong. Salin link Scribd terlebih dahulu.');
        return;
      }
      urlInput.value = copiedText;
      setStatus('Link berhasil ditempel. Tekan “Buka di Scribd” untuk melanjutkan.', 'success');
    } catch {
      setStatus('Browser tidak mengizinkan akses clipboard. Tempel link secara manual dengan Ctrl+V.', 'error');
      urlInput.focus();
    }
  });

  openButton.addEventListener('click', () => {
    const url = parseScribdUrl();
    if (!url) return;

    window.open(url.href, '_blank', 'noopener,noreferrer');
    setStatus('Halaman Scribd dibuka. Gunakan tombol Download di Scribd jika unduhan disediakan untuk dokumen ini.', 'success');
  });

  urlInput.addEventListener('input', () => setStatus(''));
  urlInput.addEventListener('keydown', event => {
    if (event.key === 'Enter') {
      event.preventDefault();
      openButton.click();
    }
  });
})();
