import { useState } from "react";
import {
  ChevronRight,
  Folder,
  FolderOpen,
  FileCode2,
  FileText,
  FileJson,
  Braces,
} from "lucide-react";
import { detectLanguage } from "../context/AppState.jsx";

/**
 * Recursive file-tree node. Folders expand/collapse on click; files call
 * `onSelect(node)`. Icons are chosen by extension / language.
 */
export default function FileTree({ nodes, activePath, onSelect, depth = 0 }) {
  return (
    <ul className="select-none">
      {nodes.map((node) => (
        <TreeRow
          key={node.path}
          node={node}
          activePath={activePath}
          onSelect={onSelect}
          depth={depth}
        />
      ))}
    </ul>
  );
}

function TreeRow({ node, activePath, onSelect, depth }) {
  const [open, setOpen] = useState(depth < 1);
  const isDir = node.type === "dir";
  const isActive = !isDir && activePath === node.path;

  const handleClick = () => {
    if (isDir) setOpen((o) => !o);
    else onSelect(node);
  };

  return (
    <li>
      <button
        type="button"
        onClick={handleClick}
        className={`group flex w-full items-center gap-1.5 rounded px-1.5 py-[3px] text-left text-[13px] leading-tight transition-colors ${
          isActive
            ? "bg-dex-accent/15 text-dex-accent"
            : "text-dex-text hover:bg-dex-elevated"
        }`}
        style={{ paddingLeft: `${depth * 12 + 6}px` }}
      >
        {isDir ? (
          <>
            <ChevronRight
              size={14}
              className={`shrink-0 text-dex-muted transition-transform ${
                open ? "rotate-90" : ""
              }`}
            />
            {open ? (
              <FolderOpen size={15} className="shrink-0 text-dex-accent" />
            ) : (
              <Folder size={15} className="shrink-0 text-dex-accent" />
            )}
          </>
        ) : (
          <>
            <span className="w-[14px] shrink-0" />
            <FileIcon name={node.name} language={node.language} />
          </>
        )}
        <span className="truncate">{node.name}</span>
      </button>

      {isDir && open && node.children?.length > 0 && (
        <FileTree
          nodes={node.children}
          activePath={activePath}
          onSelect={onSelect}
          depth={depth + 1}
        />
      )}
    </li>
  );
}

function FileIcon({ name, language }) {
  const lang = language || detectLanguage(name);
  const cls = "shrink-0";
  switch (lang) {
    case "java":
    case "kotlin":
    case "smali":
      return <FileCode2 size={15} className={`${cls} text-dex-warn`} />;
    case "json":
      return <FileJson size={15} className={`${cls} text-dex-warn`} />;
    case "xml":
      return <Braces size={15} className={`${cls} text-dex-accent2`} />;
    case "yaml":
    case "yml":
      return <FileJson size={15} className={`${cls} text-dex-purple`} />;
    case "markdown":
    case "md":
      return <FileText size={15} className={`${cls} text-dex-muted`} />;
    default:
      return <FileText size={15} className={`${cls} text-dex-muted`} />;
  }
}
