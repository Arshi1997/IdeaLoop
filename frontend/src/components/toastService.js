let toastId = 0;

const showToast = (message, type, options = {}) => {
  window.dispatchEvent(
    new CustomEvent("idealoop-toast", {
      detail: {
        id: options.id ?? ++toastId,
        message,
        type,
        duration: options.duration ?? 3000
      }
    })
  );
};

const toast = {
  success: (message, options) => showToast(message, "success", options),
  error: (message, options) => showToast(message, "error", options),
  info: (message, options) => showToast(message, "info", options)
};

export default toast;
