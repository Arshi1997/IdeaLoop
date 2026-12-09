import { useState } from "react";
import { useNavigate, useSearchParams } from "react-router-dom";
import { Plus, Search } from "lucide-react";

import IdeaTable from "../../components/IdeaTable";
import { useIdeas } from "../../context/IdeaContext";

function MyIdeas({
  title = "My Ideas",
  fixedStatus = "All"
}) {

  const { ideas } = useIdeas();
  const navigate = useNavigate();
  const [searchParams] = useSearchParams();

  const [search, setSearch] = useState("");
  const [status, setStatus] = useState(searchParams.get("status") || "All");
  const [sort, setSort] = useState("default");

  const email = sessionStorage.getItem("email");

  const filteredIdeas = ideas
    .filter((idea) => {

      const matchesUser = idea.email === email;

      const matchesSearch =
        `${idea.id} ${idea.title}`
          .toLowerCase()
          .includes(search.toLowerCase());

      const selectedStatus =
        fixedStatus === "All" ? status : fixedStatus;

      const matchesStatus = selectedStatus === "All" ||
        (selectedStatus === "Implemented"
          ? idea.progress === 100
          : idea.status === selectedStatus);

      return (
        matchesUser &&
        matchesSearch &&
        matchesStatus
      );
    })
    .sort((a, b) => {

      if (sort === "highest") {
        return (b.score ?? -1) - (a.score ?? -1);
      }

      if (sort === "lowest") {
        return (a.score ?? 101) - (b.score ?? 101);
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
          <p>View and manage your submitted ideas.</p>
        </div>

        <button
          className="primary-button"
          onClick={() => navigate("/user/new-idea")}
        >
          <Plus size={18} />
          New Idea
        </button>

      </div>

      <section className="content-card">

        <div className="table-toolbar">

          <div className="search-field">
            <Search size={18} />
            <input
              aria-label="Search ideas"
              placeholder="Search ideas..."
              value={search}
              onChange={(e) => setSearch(e.target.value)}
            />
          </div>

          {fixedStatus === "All" && (
            <select
              aria-label="Filter by status"
              value={status}
              onChange={(e) => setStatus(e.target.value)}
            >
              <option value="All">All Status</option>
              <option>Draft</option>
              <option>Under Review</option>
              <option>Approved</option>
              <option>Rejected</option>
              <option>Collaboration</option>
              <option>On Hold</option>
              <option>Needs Revision</option>
              <option>Implemented</option>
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

        <IdeaTable ideas={filteredIdeas} />

        <p className="table-count">
          Showing {filteredIdeas.length} ideas
        </p>

      </section>

    </div>
  );
}

export default MyIdeas;
