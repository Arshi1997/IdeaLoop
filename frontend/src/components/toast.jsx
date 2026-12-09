
import { useState, useEffect, useRef } from "react";

import {
  CheckCircle,
  XCircle,
  Info,
  X
} from "lucide-react";

import "./toast.css";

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

  success: (message, options) =>
    showToast(message, "success", options),

  error: (message, options) =>
    showToast(message, "error", options),

  info: (message, options) =>
    showToast(message, "info", options)

};

export function Toaster() {

  const [notifications, setNotifications] =
    useState([]);

  const timers = useRef(new Map());

  const removeToast = (id) => {

    clearTimeout(timers.current.get(id));

    timers.current.delete(id);

    setNotifications((previous) =>
      previous.filter((item) => item.id !== id)
    );

  };

  useEffect(() => {

    const activeTimers = timers.current;

    const handleToast = (event) => {

      const notification = event.detail;

      clearTimeout(
        activeTimers.get(notification.id)
      );

      setNotifications((previous) => [
        ...previous.filter(
          (item) => item.id !== notification.id
        ),
        notification
      ]);

      const timer = setTimeout(() => {

        setNotifications((previous) =>
          previous.filter(
            (item) => item.id !== notification.id
          )
        );

        activeTimers.delete(notification.id);

      }, notification.duration);

      activeTimers.set(notification.id, timer);

    };

    window.addEventListener(
      "idealoop-toast",
      handleToast
    );

    return () => {

      window.removeEventListener(
        "idealoop-toast",
        handleToast
      );

      activeTimers.forEach((timer) =>
        clearTimeout(timer)
      );

      activeTimers.clear();

    };

  }, []);

  return (
    <div className="toast-container">

      {notifications.map((notification) => (

        <div
          key={notification.id}
          className={`custom-toast toast-${notification.type}`}
          role={
            notification.type === "error"
              ? "alert"
              : "status"
          }
        >

          <div className="toast-icon">

            {notification.type === "success" && (
              <CheckCircle size={22} />
            )}

            {notification.type === "error" && (
              <XCircle size={22} />
            )}

            {notification.type === "info" && (
              <Info size={22} />
            )}

          </div>

          <div className="toast-message">
            {notification.message}
          </div>

          <button
            type="button"
            className="toast-close"
            aria-label="Close notification"
            onClick={() =>
              removeToast(notification.id)
            }
          >
            <X size={17} />
          </button>

        </div>

      ))}

    </div>
  );
}

export default toast;
