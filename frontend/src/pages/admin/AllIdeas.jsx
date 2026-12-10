import { useSearchParams } from "react-router-dom";
import { useState } from "react";
import { Search } from "lucide-react";

import IdeaTable from "../../components/IdeaTable";
import { useIdeas } from "../../context/IdeaContext";

const statusGroups = {
  Pending: ["Submitted", "Re-submitted", "Under Review"],
  Active: ["Approved", "In Progress", "Delivered"],
};

function AllIdeas({ title = "All Ideas", fixedStatus = "All" }) {
  const { backendIdeas, error } = useIdeas();

  const [search, setSearch] = useState("");
  const [params, setParams] = useSearchParams();
  const status = params.get("status") || "All";
  const [sort, setSort] = useState("default");
  const [visibleCount, setVisibleCount] = useState(0);

  const fixedStatuses = Array.isArray(fixedStatus)
    ? fixedStatus
    : fixedStatus === "All"
    ? null
    : [fixedStatus];

  const statusOptions = [...new Set([...backendIdeas.map((idea) => idea.status), status])]
    .filter((option) => option && option !== "All")
    .sort((a, b) => a.localeCompare(b));

  const filteredIdeas = backendIdeas
    .filter((idea) => {
      const matchesSearch =
        `${idea.id} ${idea.title} ${idea.submittedBy || ""} ${idea.department || ""}`
          .toLowerCase()
          .includes(search.toLowerCase());

      const matchesStatus = fixedStatuses
        ? fixedStatuses.includes(idea.status)
        : status === "All" || (statusGroups[status] || [status]).includes(idea.status);

      return matchesSearch && matchesStatus;
    })
    .sort((a, b) => {
      if (sort === "highest") {
        return (b.effectiveScore ?? b.score ?? -1) - (a.effectiveScore ?? a.score ?? -1);
      }
      if (sort === "lowest") {
        return (a.effectiveScore ?? a.score ?? 99) - (b.effectiveScore ?? b.score ?? 99);
      }
      if (sort === "title") {
        return a.title.localeCompare(b.title);
      }
      return 0;
    });

  return (
    <div>
      <div className="page-header">
        <div>
          <h1>{title}</h1>
          <p>Review and manage employee innovations.</p>
        </div>
      </div>

      {error && (
        <div className="error-message" role="alert">
          {error}
        </div>
      )}

      <section className="content-card">
        <div className="table-toolbar">
          <div className="search-field">
            <Search size={18} />
            <input
              aria-label="Search all ideas"
              placeholder="Search by idea, user or department..."
              value={search}
              onChange={(e) => setSearch(e.target.value)}
            />
          </div>

          {!fixedStatuses && statusOptions.length > 0 && (
            <select
              aria-label="Filter by status"
              value={status}
              onChange={(event) => {
                const value = event.target.value;
                setParams((previous) => {
                  const next = new URLSearchParams(previous);
                  if (value === "All") next.delete("status");
                  else next.set("status", value);
                  return next;
                });
              }}
            >
              <option value="All">All statuses</option>
              {statusOptions.map((option) => (
                <option key={option} value={option}>
                  {option === "Pending" ? "Pending review" : option === "Active" ? "Approved & active" : option}
                </option>
              ))}
            </select>
          )}

          <select
            aria-label="Sort ideas"
            value={sort}
            onChange={(e) => setSort(e.target.value)}
          >
            <option value="default">Sort By</option>
            <option value="highest">Highest Score</option>
            <option value="lowest">Lowest Score</option>
            <option value="title">Title A-Z</option>
          </select>
        </div>

        <IdeaTable
          hideStatusFilter
          ideas={filteredIdeas}
          showUser
          onVisibleCountChange={setVisibleCount}
        />

        <p className="table-count">Showing {visibleCount} ideas</p>
      </section>
    </div>
  );
}

export default AllIdeas;
