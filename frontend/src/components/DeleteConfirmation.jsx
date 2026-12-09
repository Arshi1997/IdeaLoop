import { Trash2, X } from "lucide-react";
import { useEffect, useRef } from "react";

import "./DeleteConfirmation.css";

function DeleteConfirmation({
  idea,
  onConfirm,
  onCancel
}) {

  const cancelRef = useRef(null);

  useEffect(() => {

    cancelRef.current?.focus();

    const handleEscape = (event) => {

      if (event.key === "Escape") {
        onCancel();
      }

    };

    document.addEventListener(
      "keydown",
      handleEscape
    );

    return () => {
      document.removeEventListener(
        "keydown",
        handleEscape
      );
    };

  }, [onCancel]);

  if (!idea) {
    return null;
  }

  return (
    <div
      className="delete-modal-overlay"
      onClick={onCancel}
    >

      <div
        className="delete-modal"
        role="dialog"
        aria-modal="true"
        aria-labelledby="delete-modal-title"
        onClick={(event) =>
          event.stopPropagation()
        }
      >

        <div className="delete-modal-header">

          <div className="delete-modal-icon">
            <Trash2 size={24} />
          </div>

          <button
            type="button"
            className="modal-close-button"
            aria-label="Close confirmation"
            onClick={onCancel}
          >
            <X size={20} />
          </button>

        </div>

        <h2 id="delete-modal-title">
          Delete Idea?
        </h2>

        <p>
          Are you sure you want to delete
          the following idea?
        </p>

        <div className="delete-idea-info">

          <strong>{idea.title}</strong>

          <span>{idea.id}</span>

        </div>

        <p>
          This idea will be removed from all
          active listings.
        </p>

        <div className="delete-modal-actions">

          <button
            ref={cancelRef}
            type="button"
            className="secondary-button"
            onClick={onCancel}
          >
            Cancel
          </button>

          <button
            type="button"
            className="danger-button"
            onClick={onConfirm}
          >
            <Trash2 size={16} />
            Delete Idea
          </button>

        </div>

      </div>

    </div>
  );
}

export default DeleteConfirmation;