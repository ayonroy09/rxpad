import {
  useEffect,
  useId,
  useMemo,
  useRef,
  useState,
  type ReactNode,
} from "react";

interface SearchBoxProps<T> {
  items: T[];
  search: (items: T[], query: string) => T[];
  renderMatch: (item: T) => ReactNode;
  renderDetail: (item: T) => ReactNode;
  placeholder: string;
  initialHint: string;
  emptyText: string;
  detailLabel: string;
  resultsLabel: (n: number) => string;
}

const MAX_VISIBLE = 8;

export function SearchBox<T>(props: SearchBoxProps<T>) {
  const [query, setQuery] = useState("");
  const [open, setOpen] = useState(false);
  const [active, setActive] = useState(0);
  const [selected, setSelected] = useState<T | null>(null);
  const listRef = useRef<HTMLUListElement>(null);
  const listId = useId();
  const inputId = useId();

  const matches = useMemo(
    () => (query.trim() ? props.search(props.items, query) : []),
    [query, props.items, props.search],
  );

  useEffect(() => setActive(0), [query]);

  useEffect(() => {
    const el = listRef.current?.children[active] as HTMLElement | undefined;
    el?.scrollIntoView({ block: "nearest" });
  }, [active]);

  function pick(item: T) {
    setSelected(item);
    setQuery("");
    setOpen(false);
  }

  function onKeyDown(e: React.KeyboardEvent) {
    if (!open) return;
    if (e.key === "ArrowDown") {
      e.preventDefault();
      setActive((a) => Math.min(a + 1, matches.length - 1));
    } else if (e.key === "ArrowUp") {
      e.preventDefault();
      setActive((a) => Math.max(a - 1, 0));
    } else if (e.key === "Enter" && matches[active]) {
      e.preventDefault();
      pick(matches[active]);
    } else if (e.key === "Escape") {
      setOpen(false);
    }
  }

  const showList = open && query.trim().length > 0;

  return (
    <div className="searchbox">
      <div className="searchbox-inputwrap">
        <svg
          className="searchbox-icon"
          width="18"
          height="18"
          viewBox="0 0 24 24"
          fill="none"
          stroke="currentColor"
          strokeWidth="2"
          strokeLinecap="round"
          aria-hidden="true"
        >
          <circle cx="11" cy="11" r="7" />
          <path d="m20 20-3.5-3.5" />
        </svg>
        <input
          id={inputId}
          type="search"
          role="combobox"
          aria-expanded={showList}
          aria-controls={listId}
          aria-autocomplete="list"
          autoComplete="off"
          placeholder={props.placeholder}
          value={query}
          onChange={(e) => {
            setQuery(e.target.value);
            setOpen(true);
          }}
          onFocus={() => setOpen(true)}
          onBlur={() => setOpen(false)}
          onKeyDown={onKeyDown}
        />
      </div>

      {showList && (
        <ul
          id={listId}
          className="searchbox-list"
          ref={listRef}
          role="listbox"
          aria-label={props.resultsLabel(matches.length)}
        >
          {matches.length === 0 && (
            <li className="searchbox-empty" role="option" aria-selected={false}>
              {props.emptyText}
            </li>
          )}
          {matches.slice(0, MAX_VISIBLE).map((item, i) => (
            <li
              key={i}
              role="option"
              aria-selected={i === active}
              className={i === active ? "active" : undefined}
              onMouseDown={(e) => {
                e.preventDefault();
                pick(item);
              }}
              onMouseEnter={() => setActive(i)}
            >
              {props.renderMatch(item)}
            </li>
          ))}
          {matches.length > MAX_VISIBLE && (
            <li className="searchbox-more" aria-hidden="true">
              {props.resultsLabel(matches.length)}
            </li>
          )}
        </ul>
      )}

      {selected !== null && (
        <div className="searchbox-detail">
          <div className="searchbox-detail-label">{props.detailLabel}</div>
          {props.renderDetail(selected)}
        </div>
      )}

      {selected === null && query.trim() === "" && (
        <p className="searchbox-hint">{props.initialHint}</p>
      )}
    </div>
  );
}
