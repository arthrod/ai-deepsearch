import { useState } from "react";
import { Search, ExternalLink } from "lucide-react";
import ReactMarkdown from "react-markdown";
import type { OurMessageAnnotation } from "~/server/system-context";

const Markdown = ({ children }: { children: string }): JSX.Element => {
  return <ReactMarkdown>{children}</ReactMarkdown>;
};

export const ReasoningSteps = ({
  annotations,
}: {
  annotations: OurMessageAnnotation[];
}) => {
  const [openStep, setOpenStep] = useState<number | null>(null);

  if (annotations.length === 0) return null;

  return (
    <div className="mb-4 w-full">
      <ul className="space-y-1">
        {annotations.map((annotation, index) => {
          const isOpen = openStep === index;

          // Determine the title based on annotation type
          const title = annotation.type === "NEW_ACTION"
            ? annotation.action.title
            : "Searching sources";

          return (
            <li key={index} className="relative">
              <button
                onClick={() =>
                  setOpenStep(isOpen ? null : index)
                }
                className={`min-w-34 flex w-full flex-shrink-0 items-center rounded px-2 py-1 text-left text-sm transition-colors ${isOpen
                  ? "bg-gray-700 text-gray-200"
                  : "text-gray-400 hover:bg-gray-800 hover:text-gray-300"
                  }`}
              >
                <span
                  className={`z-10 mr-3 flex h-6 w-6 flex-shrink-0 items-center justify-center rounded-full border-2 border-gray-500 text-xs font-bold ${isOpen
                    ? "border-blue-400 text-white"
                    : "bg-gray-800 text-gray-300"
                    }`}
                >
                  {index + 1}
                </span>
                {title}
              </button>
              <div
                className={`${isOpen ? "mt-1" : "hidden"}`}
              >
                {isOpen && (
                  <div className="px-2 py-1">
                    {annotation.type === "NEW_ACTION" ? (
                      // Render action annotation
                      <>
                        <div className="text-sm italic text-gray-400">
                          <Markdown>
                            {annotation.action.reasoning}
                          </Markdown>
                        </div>
                        {annotation.action.type === "continue" && annotation.queryPlan && (
                          <div className="mt-2 space-y-2">
                            <div className="text-sm text-gray-400">
                              <strong>Plan:</strong> {annotation.queryPlan.plan}
                            </div>
                            <div className="space-y-1">
                              <div className="text-sm font-medium text-gray-300">Queries:</div>
                              {annotation.queryPlan.queries.map((query, queryIndex) => (
                                <div key={queryIndex} className="flex items-center gap-2 text-sm text-gray-400">
                                  <Search className="size-4" />
                                  <span>{query}</span>
                                </div>
                              ))}
                            </div>
                          </div>
                        )}
                      </>
                    ) : (
                      // Render sources annotation
                      <div className="mt-2 grid grid-cols-1 gap-2 md:grid-cols-2 lg:grid-cols-3">
                        {annotation.sources.map((source, sourceIndex) => (
                          <a
                            key={sourceIndex}
                            href={source.url}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="group flex flex-col gap-2 rounded-lg border border-gray-700 bg-gray-800 p-3 transition-colors hover:border-gray-600 hover:bg-gray-700"
                          >
                            <div className="flex items-start gap-2">
                              {source.favicon && (
                                <img
                                  src={source.favicon}
                                  alt=""
                                  className="mt-0.5 h-4 w-4 flex-shrink-0"
                                  onError={(e) => {
                                    // Hide the image if it fails to load
                                    e.currentTarget.style.display = 'none';
                                  }}
                                />
                              )}
                              <div className="flex-1 overflow-hidden">
                                <div className="flex items-start justify-between gap-1">
                                  <h3 className="line-clamp-2 text-sm font-medium text-gray-200 group-hover:text-blue-400">
                                    {source.title}
                                  </h3>
                                  <ExternalLink className="mt-0.5 h-3 w-3 flex-shrink-0 text-gray-500" />
                                </div>
                                <p className="mt-1 line-clamp-2 text-xs text-gray-400">
                                  {source.snippet}
                                </p>
                              </div>
                            </div>
                          </a>
                        ))}
                      </div>
                    )}
                  </div>
                )}
              </div>
            </li>
          );
        })}
      </ul>
    </div>
  );
}; 