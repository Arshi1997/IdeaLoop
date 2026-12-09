function StatCard({ title, count, icon: Icon, color }) {

  return (
    <div className="stat-card">

      <div
        className="stat-icon"
        style={{
          color: color,
          backgroundColor: `${color}15`
        }}
      >
        <Icon size={23} />
      </div>

      <div className="stat-info">
        <p>{title}</p>
        <h2>{count}</h2>
      </div>

    </div>
  );
}

export default StatCard;