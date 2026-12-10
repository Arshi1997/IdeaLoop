import "./BrandWordmark.css";

export default function BrandWordmark() {
  return (
    <span className="brand-wordmark">
      Idea<span className="brand-wordmark-loop">
        <span className="brand-wordmark-top" aria-hidden="true" />
        <span className="brand-wordmark-letter">P</span>oo<span className="brand-wordmark-letter">L</span>
        <span className="brand-wordmark-bottom" aria-hidden="true" />
      </span>
    </span>
  );
}
