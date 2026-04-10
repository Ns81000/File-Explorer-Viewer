import React, { useState, useMemo, useCallback, useEffect } from 'react';
import { 
  Upload, FileText, ChevronRight, Folder, Search, LayoutGrid, 
  List, ArrowLeft, ArrowRight, Menu, FolderOpen, HardDrive,
  Copy, Check, Download
} from 'lucide-react';
import './index.css';

export type FileItem = {
  name: string;
  type: 'file' | 'directory';
  size?: number;
  date?: string;
  children?: Record<string, FileItem>;
  path: string;
};

function formatSize(bytes: number) {
  if (bytes === 0) return 'Zero bytes';
  const k = 1024;
  const sizes = ['bytes', 'KB', 'MB', 'GB', 'TB'];
  const i = Math.floor(Math.log(bytes) / Math.log(k));
  if (i === 0) return `${bytes} bytes`;
  return parseFloat((bytes / Math.pow(k, i)).toFixed(2)) + ' ' + sizes[i];
}

function parseDirectoryListing(text: string, rootName: string = 'Workspace'): FileItem {
  const lines = text.split('\n');
  const fileSystem: FileItem = { name: rootName, type: 'directory', children: {}, path: '' };
  let currentDirString: string | null = null;
  
  function getOrMakeDir(fullPath: string) {
    const parts = fullPath.split('\\').filter(Boolean);
    let current = fileSystem;
    
    for (const part of parts) {
      if (!current.children) current.children = {};
      if (!current.children[part]) {
         current.children[part] = { 
           name: part, 
           type: 'directory', 
           children: {}, 
           path: current.path ? `${current.path}\\${part}` : part 
         };
      }
      current = current.children[part];
    }
    return current;
  }

  const dirRegex = / Directory of (.+)/;
  const relaxedRegex = /^(.+?)\s+(<DIR>|[\d,]+)\s+(.+)$/i;

  for (let line of lines) {
    line = line.trimEnd();
    const dirMatch = line.match(dirRegex);
    if (dirMatch) {
       currentDirString = dirMatch[1].trim();
       getOrMakeDir(currentDirString); 
       continue;
    }
    
    if (currentDirString) {
       const match = line.trimStart().match(relaxedRegex);
       if (line.includes('File(s)') || line.includes('Dir(s)') || line.includes('bytes free')) continue;
       
       if (match) {
          const dateStr = match[1].trim();
          const sizeOrDir = match[2];
          const name = match[3];
          
          if (name === '.' || name === '..') continue;
          
          const currentDir = getOrMakeDir(currentDirString);
          if (!currentDir.children) currentDir.children = {};
          
          if (sizeOrDir === '<DIR>') {
             if (!currentDir.children[name]) {
               currentDir.children[name] = {
                 name, type: 'directory', children: {}, path: currentDir.path ? `${currentDir.path}\\${name}` : name, date: dateStr
               };
             } else {
                 if (dateStr) currentDir.children[name].date = dateStr;
             }
          } else {
             const sizeBytes = parseInt(sizeOrDir.replace(/,/g, ''), 10);
             if (!isNaN(sizeBytes)) {
                 currentDir.children[name] = {
                   name, type: 'file', size: sizeBytes, date: dateStr, path: currentDir.path ? `${currentDir.path}\\${name}` : name
                 };
             }
          }
       }
    }
  }
  return fileSystem;
}

const SidebarNode = React.memo(({ 
  node, depth, currentPath, onNavigate 
}: { 
  node: FileItem; depth: number; currentPath: string; onNavigate: (path: string) => void 
}) => {
  if (node.type !== 'directory') return null;
  
  const isRoot = depth === 0;
  const children = node.children ? Object.values(node.children).filter(c => c.type === 'directory') : [];
  
  const [isExpanded, setIsExpanded] = useState(isRoot || currentPath.startsWith(node.path));

  useEffect(() => {
    if (currentPath.startsWith(node.path)) {
      setIsExpanded(true);
    }
  }, [currentPath, node.path]);

  const isActive = currentPath === node.path;
  const hasChildren = children.length > 0;

  const handleToggle = (e: React.MouseEvent) => {
    e.stopPropagation();
    if (hasChildren) setIsExpanded(!isExpanded);
  };

  const handleSelect = (e: React.MouseEvent) => {
    e.stopPropagation();
    onNavigate(node.path);
  };

  return (
    <div className="tree-node-container">
      <div 
        className={`tree-item-row ${isActive ? 'active' : ''}`}
        onClick={handleSelect}
      >
        <div className="tree-toggle-block" onClick={handleToggle}>
          <ChevronRight 
             size={12} 
             style={{ 
               transform: isExpanded ? 'rotate(90deg)' : 'none', 
               opacity: hasChildren ? 1 : 0,
               transition: 'transform 0.15s ease'
             }} 
          />
        </div>
        <div className="tree-icon-wrapper">
           {isRoot ? <HardDrive size={14} /> : (isExpanded ? <FolderOpen size={14}/> : <Folder size={14} fill="currentColor" fillOpacity={0.5}/>)}
        </div>
        <span className="tree-label">
          {node.name}
        </span>
      </div>
      
      {isExpanded && hasChildren && (
        <div className="tree-children">
          {children.map(child => (
            <SidebarNode 
               key={child.path} 
               node={child} 
               depth={depth + 1} 
               currentPath={currentPath} 
               onNavigate={onNavigate} 
            />
          ))}
        </div>
      )}
    </div>
  );
});

export default function App() {
  const [rootFs, setRootFs] = useState<FileItem | null>(null);
  const [currentPath, setCurrentPath] = useState<string>('');
  const [history, setHistory] = useState<string[]>([]);
  const [historyIndex, setHistoryIndex] = useState(-1);
  const [viewMode, setViewMode] = useState<'grid' | 'list'>('grid');
  const [searchQuery, setSearchQuery] = useState('');
  const [selectedFile, setSelectedFile] = useState<string | null>(null);
  const [sidebarOpen, setSidebarOpen] = useState(false);
  const [copied, setCopied] = useState(false);

  const batScript = `@echo off\n\n:: Get the current directory where the script is running.  This is crucial.\nset "scriptDir=%~dp0"\n\n:: Create the output file name in the script's directory.\nset "outputFile=%scriptDir%directory_listing.txt"\n\n:: Run the dir /s command and redirect the output to the file.  Use > to overwrite, or >> to append.\ndir /s > "%outputFile%"\n\n:: (Optional) Provide feedback to the user.\necho Directory listing saved to: %outputFile%\n\n::(optional) open the output file\n::start notepad "%outputFile%"\n\n::(optional)pause so the user see the message before closing the cmd\npause\n\nexit /b 0`;

  const copyScript = () => {
    navigator.clipboard.writeText(batScript);
    setCopied(true);
    setTimeout(() => setCopied(false), 2000);
  };

  const downloadScript = () => {
    const blob = new Blob([batScript], { type: 'text/plain' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = 'list_directory.bat';
    a.click();
    URL.revokeObjectURL(url);
  };

  const handleFileUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;

    const reader = new FileReader();
    reader.onload = (event) => {
      const text = event.target?.result as string;
      const parsed = parseDirectoryListing(text, file.name);
      setRootFs(parsed);
      
      let navRoot = parsed;
      if (parsed.children && Object.keys(parsed.children).length === 1) {
          const childKey = Object.keys(parsed.children)[0];
          navRoot = parsed.children[childKey];
      }
      setCurrentPath(navRoot.path);
      setHistory([navRoot.path]);
      setHistoryIndex(0);
    };
    reader.readAsText(file);
  };

  const getDirectoryByPath = useCallback((path: string): FileItem | null => {
    if (!rootFs) return null;
    if (path === '') return rootFs;
    const parts = path.split('\\').filter(Boolean);
    let current = rootFs;
    for (const part of parts) {
      if (current.children && current.children[part]) {
        current = current.children[part];
      } else {
        return null;
      }
    }
    return current;
  }, [rootFs]);

  const displayedItems = useMemo(() => {
    const currentDir = getDirectoryByPath(currentPath);
    let items = currentDir?.children ? Object.values(currentDir.children) : [];
    
    if (searchQuery) {
       const results: FileItem[] = [];
       const searchTree = (node: FileItem) => {
           if (node.name.toLowerCase().includes(searchQuery.toLowerCase()) && node.path !== '') {
               results.push(node);
           }
           if (node.children) {
               Object.values(node.children).forEach(searchTree);
           }
       };
       if (rootFs) searchTree(rootFs);
       items = results;
    } else {
      items.sort((a, b) => {
          if (a.type === 'directory' && b.type === 'file') return -1;
          if (a.type === 'file' && b.type === 'directory') return 1;
          return a.name.localeCompare(b.name);
      });
    }
    return items;
  }, [currentPath, searchQuery, rootFs, getDirectoryByPath]);

  const handleNavigate = useCallback((path: string) => {
    setCurrentPath(prev => {
       if (prev === path) return prev;
       setHistory(h => {
         const newH = h.slice(0, historyIndex + 1);
         newH.push(path);
         setHistoryIndex(newH.length - 1);
         return newH;
       });
       return path;
    });
    setSearchQuery('');
    setSelectedFile(null);
    setSidebarOpen(false);
  }, [historyIndex]);

  const handleItemClick = (e: React.MouseEvent, item: FileItem) => {
    e.stopPropagation();
    // Intelligent mobile/responsive interaction: 
    // If it's a directory and already selected, subsequent clicks navigate directly.
    if (item.type === 'directory' && selectedFile === item.path) {
      handleNavigate(item.path);
    } else {
      setSelectedFile(item.path);
    }
  };

  const goBack = () => {
    if (historyIndex > 0) {
      setHistoryIndex(historyIndex - 1);
      setCurrentPath(history[historyIndex - 1]);
      setSearchQuery('');
      setSelectedFile(null);
    }
  };

  const goForward = () => {
    if (historyIndex < history.length - 1) {
      setHistoryIndex(historyIndex + 1);
      setCurrentPath(history[historyIndex + 1]);
      setSearchQuery('');
      setSelectedFile(null);
    }
  };

  const renderName = (name: string) => {
    if (!searchQuery) return name;
    const index = name.toLowerCase().indexOf(searchQuery.toLowerCase());
    if (index === -1) return name;
    return (
      <>
        {name.substring(0, index)}
        <span className="search-highlight">{name.substring(index, index + searchQuery.length)}</span>
        {name.substring(index + searchQuery.length)}
      </>
    );
  };

  const currentDirName = React.useMemo(() => {
    if (searchQuery) return 'Search Results';
    if (!currentPath) return rootFs?.name || 'Workspace';
    const parts = currentPath.split('\\').filter(Boolean);
    return parts[parts.length - 1];
  }, [currentPath, searchQuery, rootFs]);

  const breadcrumbParts = currentPath.split('\\').filter(Boolean);

  if (!rootFs) {
    return (
      <div className="upload-wrapper">
        <div className="upload-card">
          <Folder size={64} className="upload-icon" strokeWidth={1} />
          <h1>File Explorer</h1>
          <p>
            Upload a `directory_listing.txt` file generated by Windows `dir /s` to interact with your file system in a beautiful, macOS-inspired interface.
          </p>
          <div className="btn-upload">
            <Upload size={16} />
            <span>Open System Log</span>
            <input type="file" accept=".txt" onChange={handleFileUpload} />
          </div>

          <div className="script-section">
            <div className="script-section-header">
               <h3>Need the script? Get it here</h3>
               <div className="script-actions">
                 <button className="btn-secondary" onClick={copyScript} title="Copy to Clipboard">
                   {copied ? <Check size={14} color="var(--accent-color)" /> : <Copy size={14} />}
                   {copied ? 'Copied' : 'Copy Code'}
                 </button>
                 <button className="btn-secondary" onClick={downloadScript} title="Download .bat file">
                   <Download size={14} /> Download Script
                 </button>
               </div>
            </div>
            <div className="script-code">
               {batScript}
            </div>
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="app-container">
      <div 
         className={`sidebar-overlay ${sidebarOpen ? 'open' : ''}`} 
         onClick={() => setSidebarOpen(false)} 
      />
      
      <aside className={`sidebar ${sidebarOpen ? 'open' : ''}`}>
        <div className="sidebar-header-drag">
          <div className="mac-traffic-lights">
            <div className="traffic-light traffic-close"></div>
            <div className="traffic-light traffic-min"></div>
            <div className="traffic-light traffic-max"></div>
          </div>
        </div>
        <div className="sidebar-title">Locations</div>
        <div className="sidebar-content">
          <SidebarNode 
             node={rootFs} 
             depth={0} 
             currentPath={currentPath} 
             onNavigate={handleNavigate} 
          />
        </div>
        <div className="sidebar-drag-handle"></div>
      </aside>

      <div className="main-area">
        <header className="toolbar">
          <button className="mobile-toggle" onClick={() => setSidebarOpen(!sidebarOpen)}>
            <Menu size={18} />
          </button>

          <div className="nav-arrows">
            <button className="nav-arrow-btn left" disabled={historyIndex <= 0} onClick={goBack}>
              <ArrowLeft size={16} />
            </button>
            <button className="nav-arrow-btn right" disabled={historyIndex >= history.length - 1} onClick={goForward}>
              <ArrowRight size={16} />
            </button>
          </div>

          <div className="toolbar-title">
             {currentDirName}
          </div>

          <div className="view-controls">
            <div className={`view-btn left ${viewMode === 'grid' ? 'active' : ''}`} onClick={() => setViewMode('grid')}>
               <LayoutGrid size={14} />
            </div>
            <div className={`view-btn right ${viewMode === 'list' ? 'active' : ''}`} onClick={() => setViewMode('list')}>
               <List size={15} />
            </div>
          </div>

          <div className="search-box">
            <Search size={14} className="search-icon" />
            <input 
              type="text" 
              placeholder="Search" 
              value={searchQuery}
              onChange={e => setSearchQuery(e.target.value)}
            />
          </div>
        </header>
        
        {!searchQuery && (
          <div className="path-bar">
            <div className="path-crumb" onClick={() => handleNavigate('')}>{rootFs.name}</div>
            {breadcrumbParts.map((part, index) => {
              const currentCrumbPath = breadcrumbParts.slice(0, index + 1).join('\\');
              // Auto-scroll the path-bar to the end using a simple DOM interaction trick if preferred,
              // but purely styling handles it cleanly enough.
              return (
                <React.Fragment key={currentCrumbPath}>
                  <ChevronRight size={12} className="path-separator" />
                  <div className="path-crumb" onClick={() => handleNavigate(currentCrumbPath)}>
                    {part}
                  </div>
                </React.Fragment>
              );
            })}
          </div>
        )}

        <div className="viewport-area" onClick={() => setSelectedFile(null)}>
          {displayedItems.length === 0 ? (
            <div className="empty-view">
              <Folder size={48} opacity={0.2} />
              <p>0 items</p>
            </div>
          ) : viewMode === 'grid' ? (
            <div className="view-grid">
              {displayedItems.map(item => (
                <div 
                  key={item.path} 
                  className={`grid-item ${selectedFile === item.path ? 'selected' : ''}`}
                  onClick={(e) => handleItemClick(e, item)}
                  onDoubleClick={() => {
                      if (item.type === 'directory') handleNavigate(item.path);
                  }}
                >
                  {item.type === 'directory' ? 
                    <Folder size={56} className="grid-icon" fill="currentColor" fillOpacity={0.5} strokeWidth={1} /> : 
                    <FileText size={56} className="grid-icon grid-icon-file" strokeWidth={1} />
                  }
                  <div className="grid-name">
                     <span className="grid-name-label">{renderName(item.name)}</span>
                  </div>
                </div>
              ))}
            </div>
          ) : (
            <div className="list-table-responsive">
              <table className="list-table">
                <thead>
                  <tr>
                    <th style={{ width: '50%' }}>Name</th>
                    <th style={{ width: '25%' }}>Date Modified</th>
                    <th style={{ width: '15%' }}>Size</th>
                    <th style={{ width: '10%' }}>Kind</th>
                  </tr>
                </thead>
                <tbody>
                  {displayedItems.map(item => (
                    <tr 
                      key={item.path} 
                      className={`list-row ${selectedFile === item.path ? 'selected' : ''}`}
                      onClick={(e) => handleItemClick(e, item)}
                      onDoubleClick={() => {
                          if (item.type === 'directory') handleNavigate(item.path);
                      }}
                    >
                      <td className="list-name-col">
                         {item.type === 'directory' ? 
                           <Folder size={16} className="folder-icon" fill="currentColor" fillOpacity={0.6}/> : 
                           <FileText size={16} className="file-icon" />
                         }
                         <span className="list-label-truncate">
                           {renderName(item.name)}
                         </span>
                      </td>
                      <td className="list-mute-text mono-font">{item.date || '--'}</td>
                      <td className="list-mute-text mono-font">{item.type === 'file' ? formatSize(item.size || 0) : '--'}</td>
                      <td className="list-mute-text">{item.type === 'directory' ? 'Folder' : 'Document'}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
