(function () {
  const backdrop = document.getElementById('confirm-backdrop');
  const messageEl = document.getElementById('dialog-message');
  const cancelBtn = document.getElementById('dialog-cancel');
  const confirmBtn = document.getElementById('dialog-confirm');
  if (!backdrop || !messageEl || !cancelBtn || !confirmBtn) return;

  let pendingForm = null;

  function closeDialog() {
    pendingForm = null;
    backdrop.hidden = true;
  }

  for (const btn of document.querySelectorAll('.js-remove-btn')) {
    btn.addEventListener('click', () => {
      pendingForm = btn.closest('form');
      messageEl.textContent = btn.getAttribute('data-confirm-message') || 'Remove this item from your cart?';
      backdrop.hidden = false;
    });
  }

  cancelBtn.addEventListener('click', closeDialog);

  confirmBtn.addEventListener('click', () => {
    const form = pendingForm;
    closeDialog();
    if (form) form.submit();
  });
})();
