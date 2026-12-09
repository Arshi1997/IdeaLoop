import { useState } from "react";
import { useSearchParams } from "react-router-dom";
import { Search } from "lucide-react";

import IdeaTable from "../../components/IdeaTable";
import { useIdeas } from "../../context/IdeaContext";

function AllIdeas({
  title = "All Ideas",
  fixedStatus = "All"
}) {

  const { ideas } = useIdeas();
  const [searchParams] = useSearchParams();

  const [search, setSearch] = useState("");
  const [status, setStatus] = useState(searchParams.get("status") || "All");
  const [sort, setSort] = useState("default");

  const filteredIdeas = ideas
    .filter((idea) => {

      const matchesSearch =
        `${idea.id} ${idea.title} ${idea.submittedBy} ${idea.department}`
          .toLowerCase()
          .includes(search.toLowerCase());

      const selectedStatus =
        fixedStatus === "All" ? status : fixedStatus;

      const matchesStatus = selectedStatus === "All" ||
        (selectedStatus === "Implemented"
          ? idea.progress === 100
          : idea.status === selectedStatus);

      return matchesSearch && matchesStatus;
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
          <p>Review and manage employee innovations.</p>
        </div>
      </div>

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

        <IdeaTable
          ideas={filteredIdeas}
          showUser={true}
        />

        <p className="table-count">
          Showing {filteredIdeas.length} ideas
        </p>

      </section>

    </div>
  );
}

export default AllIdeas;
