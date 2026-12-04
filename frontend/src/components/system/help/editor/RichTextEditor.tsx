import React, { useEffect, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { useEditor, useEditorState, EditorContent, ReactNodeViewRenderer, type Editor } from '@tiptap/react';
import StarterKit from '@tiptap/starter-kit';
import Image from '@tiptap/extension-image';
import { TableKit } from '@tiptap/extension-table';
import { Placeholder } from '@tiptap/extensions';
import { Menu, MenuButton, MenuItem, MenuItems } from '@headlessui/react';
import {
  AlertTriangle,
  Bold,
  CheckCircle2,
  ChevronDown,
  Code,
  Heading2,
  Heading3,
  ImagePlus,
  Info,
  Italic,
  Link as LinkIcon,
  List,
  ListOrdered,
  Minus,
  Redo2,
  ShieldCheck,
  Table as TableIcon,
  Undo2
} from 'lucide-react';
import { Callout, type CalloutKind } from './callout';
import { RoleSection } from './roleSection';
import RoleSectionView from './RoleSectionView';
import { safeHref } from '../../../../help/sanitize';
import '../../../../help/help.css';

export type EditorValue = { json: any; html: string };
const IMAGE_TYPES = ['image/png', 'image/jpeg', 'image/webp', 'image/gif'];
const IMAGE_MAX = 2 * 1024 * 1024;

/**
 * Images in the editor are fetched with the session, as in the reader: the
 * document keeps /api/help/assets/<uuid>, the screen shows a blob.
 */
const AuthImage = Image.extend<{ resolveSrc?: (src: string) => Promise<string | null> } & Record<string, any>>({
  addOptions() {
    return { ...this.parent?.(), resolveSrc: undefined };
  },
  addNodeView() {
    return ({ node }) => {
      const img = document.createElement('img');
      img.alt = node.attrs.alt || '';
      const src = node.attrs.src || '';
      const resolve = this.options.resolveSrc;
      if (resolve && /(^|\/)api\/help\/assets\//.test(src))
        resolve(src).then(url => {
          if (url) img.src = url;
        });
      else img.src = src;
      return { dom: img };
    };
  }
});

/** In the editor the role section carries its bar with the role pills; the stored markup stays the plain div. */
const EditableRoleSection = RoleSection.extend({
  addNodeView() {
    return ReactNodeViewRenderer(RoleSectionView);
  }
});

/**
 * The help editor: TipTap with a short toolbar, loaded lazily because ProseMirror is only needed by help authors. The
 * document is the JSON (the HTML beside it is what the server cleans for readers), and a changed `docKey` replaces the
 * content without counting as an edit.
 */
export default function RichTextEditor({
  value,
  docKey,
  onChange,
  onUploadImage,
  resolveImage,
  placeholder,
  labelledBy
}: {
  value: any;
  docKey: string;
  onChange: (v: EditorValue) => void;
  onUploadImage?: (file: File) => Promise<string>;
  resolveImage?: (src: string) => Promise<string | null>;
  placeholder?: string;
  labelledBy?: string;
}) {
  const latest = useRef(onChange);
  latest.current = onChange;
  const editor = useEditor({
    extensions: [
      StarterKit.configure({
        heading: { levels: [2, 3, 4] },
        link: {
          openOnClick: false,
          autolink: true,
          defaultProtocol: 'https',
          isAllowedUri: (url: string) => safeHref(url),
          HTMLAttributes: { rel: 'noopener', target: null }
        }
      }),
      AuthImage.configure({ resolveSrc: resolveImage }),
      TableKit.configure({ table: { resizable: false } }),
      Placeholder.configure({ placeholder: placeholder || '' }),
      Callout,
      EditableRoleSection
    ],
    content: value || '',
    editorProps: { attributes: { class: 'apb-prose', ...(labelledBy ? { 'aria-labelledby': labelledBy } : {}), 'aria-multiline': 'true', role: 'textbox' } },
    onUpdate: ({ editor: e }) => latest.current({ json: e.getJSON(), html: e.getHTML() })
  });

  // Another language: its own document, not an edit of this one.
  useEffect(() => {
    if (!editor) return;
    // The cursor starts at the top, where an author starts reading - not after the last block.
    editor
      .chain()
      .setContent(value || '', { emitUpdate: false })
      .setTextSelection(1)
      .run();
  }, [editor, docKey]);

  if (!editor) return null;
  return (
    <div className="apb-editor flex flex-col">
      <Toolbar editor={editor} onUploadImage={onUploadImage} />
      <EditorContent editor={editor} />
    </div>
  );
}

function ToolButton({
  label,
  active = false,
  disabled = false,
  onClick,
  children
}: {
  label: string;
  active?: boolean;
  disabled?: boolean;
  onClick: () => void;
  children: React.ReactNode;
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      disabled={disabled}
      aria-label={label}
      title={label}
      aria-pressed={active}
      // Mouse-down would take the focus and with it the selection the command is meant for.
      onMouseDown={e => e.preventDefault()}
      className={`btn-icon ${active ? 'bg-gray-100 text-gray-900 dark:bg-gray-700 dark:text-gray-100' : ''}`}
    >
      {children}
    </button>
  );
}

const Divider = () => <span aria-hidden="true" className="mx-1 h-5 w-px bg-gray-200 dark:bg-gray-700" />;

function Toolbar({ editor, onUploadImage }: { editor: Editor; onUploadImage?: (file: File) => Promise<string> }) {
  const { t } = useTranslation();
  const file = useRef<HTMLInputElement>(null);
  const [linking, setLinking] = useState<string | null>(null);
  const [uploading, setUploading] = useState(false);
  const [problem, setProblem] = useState<string | null>(null);
  const state = useEditorState({
    editor,
    selector: ({ editor: e }) => ({
      h2: e.isActive('heading', { level: 2 }),
      h3: e.isActive('heading', { level: 3 }),
      bold: e.isActive('bold'),
      italic: e.isActive('italic'),
      bullet: e.isActive('bulletList'),
      ordered: e.isActive('orderedList'),
      link: e.isActive('link'),
      code: e.isActive('codeBlock') || e.isActive('code'),
      table: e.isActive('table'),
      roles: e.isActive('roleSection'),
      callout: e.isActive('callout') ? (e.getAttributes('callout').kind as CalloutKind) : null,
      canUndo: e.can().undo(),
      canRedo: e.can().redo()
    })
  });
  const chain = () => editor.chain().focus();

  const openLink = () => setLinking(editor.getAttributes('link').href || '');
  const applyLink = () => {
    const href = (linking || '').trim();
    if (!href) chain().extendMarkRange('link').unsetLink().run();
    else if (!safeHref(href)) {
      setProblem(t('helpAdmin.linkInvalid', { defaultValue: 'Use https://, mailto: or a path inside Capisco' }));
      return;
    } else chain().extendMarkRange('link').setLink({ href }).run();
    setProblem(null);
    setLinking(null);
  };

  const pickImage = async (f: File | undefined) => {
    if (!f || !onUploadImage) return;
    if (!IMAGE_TYPES.includes(f.type)) {
      setProblem(t('helpAdmin.imageType', { defaultValue: 'PNG, JPEG, WebP or GIF only' }));
      return;
    }
    if (f.size > IMAGE_MAX) {
      setProblem(t('helpAdmin.imageSize', { defaultValue: 'Images can be at most 2 MB' }));
      return;
    }
    setUploading(true);
    setProblem(null);
    try {
      const src = await onUploadImage(f);
      if (src)
        chain()
          .setImage({ src, alt: f.name.replace(/\.[^.]+$/, '') })
          .run();
    } catch {
      setProblem(t('helpAdmin.imageFailed', { defaultValue: 'The image could not be uploaded' }));
    } finally {
      setUploading(false);
      if (file.current) file.current.value = '';
    }
  };

  const CALLOUTS: { kind: CalloutKind; icon: typeof Info; label: string }[] = [
    { kind: 'info', icon: Info, label: t('helpAdmin.calloutInfo', { defaultValue: 'Note' }) },
    { kind: 'warning', icon: AlertTriangle, label: t('helpAdmin.calloutWarning', { defaultValue: 'Warning' }) },
    { kind: 'success', icon: CheckCircle2, label: t('helpAdmin.calloutSuccess', { defaultValue: 'Success' }) }
  ];
  const menuItems = 'block w-full text-left px-3 py-1.5 text-sm text-gray-700 dark:text-gray-200 data-[focus]:bg-gray-100 dark:data-[focus]:bg-gray-700';
  const menuPanel = 'z-50 min-w-[11rem] py-1 rounded-md border border-gray-200 dark:border-gray-700 bg-white dark:bg-gray-800 focus:outline-none';
  const CalloutIcon = CALLOUTS.find(c => c.kind === state.callout)?.icon || Info;

  return (
    <div className="sticky top-0 z-10" style={{ background: 'var(--apb-surface)', borderBottom: '1px solid var(--apb-border)' }}>
      <div
        role="toolbar"
        aria-label={t('helpAdmin.toolbar', { defaultValue: 'Formatting' })}
        className="flex flex-wrap items-center gap-1"
        style={{ padding: '6px 12px' }}
      >
        <ToolButton label={t('helpAdmin.heading', { defaultValue: 'Heading' })} active={state.h2} onClick={() => chain().toggleHeading({ level: 2 }).run()}>
          <Heading2 size={16} />
        </ToolButton>
        <ToolButton
          label={t('helpAdmin.subheading', { defaultValue: 'Subheading' })}
          active={state.h3}
          onClick={() => chain().toggleHeading({ level: 3 }).run()}
        >
          <Heading3 size={16} />
        </ToolButton>
        <Divider />
        <ToolButton label={t('helpAdmin.bold', { defaultValue: 'Bold' })} active={state.bold} onClick={() => chain().toggleBold().run()}>
          <Bold size={16} />
        </ToolButton>
        <ToolButton label={t('helpAdmin.italic', { defaultValue: 'Italic' })} active={state.italic} onClick={() => chain().toggleItalic().run()}>
          <Italic size={16} />
        </ToolButton>
        <Divider />
        <ToolButton label={t('helpAdmin.bulletList', { defaultValue: 'List' })} active={state.bullet} onClick={() => chain().toggleBulletList().run()}>
          <List size={16} />
        </ToolButton>
        <ToolButton
          label={t('helpAdmin.orderedList', { defaultValue: 'Numbered list' })}
          active={state.ordered}
          onClick={() => chain().toggleOrderedList().run()}
        >
          <ListOrdered size={16} />
        </ToolButton>
        <Divider />
        <ToolButton label={t('helpAdmin.link', { defaultValue: 'Link' })} active={state.link} onClick={openLink}>
          <LinkIcon size={16} />
        </ToolButton>
        {onUploadImage && (
          <ToolButton label={t('helpAdmin.image', { defaultValue: 'Image' })} disabled={uploading} onClick={() => file.current?.click()}>
            <ImagePlus size={16} />
          </ToolButton>
        )}
        <Menu as="div" className="relative">
          <MenuButton
            className={`btn-icon ${state.table ? 'bg-gray-100 dark:bg-gray-700' : ''}`}
            aria-label={t('helpAdmin.table', { defaultValue: 'Table' })}
            title={t('helpAdmin.table', { defaultValue: 'Table' })}
            onMouseDown={(e: React.MouseEvent) => e.preventDefault()}
          >
            <TableIcon size={16} />
            <ChevronDown size={12} />
          </MenuButton>
          <MenuItems anchor="bottom start" className={menuPanel} style={{ boxShadow: 'var(--apb-shadow-float)' }}>
            {!state.table ? (
              <MenuItem>
                <button type="button" className={menuItems} onClick={() => chain().insertTable({ rows: 3, cols: 3, withHeaderRow: true }).run()}>
                  {t('helpAdmin.tableInsert', { defaultValue: 'Insert table' })}
                </button>
              </MenuItem>
            ) : (
              <>
                <MenuItem>
                  <button type="button" className={menuItems} onClick={() => chain().addRowAfter().run()}>
                    {t('helpAdmin.tableRow', { defaultValue: 'Add row' })}
                  </button>
                </MenuItem>
                <MenuItem>
                  <button type="button" className={menuItems} onClick={() => chain().addColumnAfter().run()}>
                    {t('helpAdmin.tableColumn', { defaultValue: 'Add column' })}
                  </button>
                </MenuItem>
                <MenuItem>
                  <button type="button" className={menuItems} onClick={() => chain().deleteRow().run()}>
                    {t('helpAdmin.tableDeleteRow', { defaultValue: 'Remove row' })}
                  </button>
                </MenuItem>
                <MenuItem>
                  <button type="button" className={menuItems} onClick={() => chain().deleteColumn().run()}>
                    {t('helpAdmin.tableDeleteColumn', { defaultValue: 'Remove column' })}
                  </button>
                </MenuItem>
                <MenuItem>
                  <button type="button" className={menuItems} onClick={() => chain().deleteTable().run()}>
                    {t('helpAdmin.tableDelete', { defaultValue: 'Remove table' })}
                  </button>
                </MenuItem>
              </>
            )}
          </MenuItems>
        </Menu>
        <Menu as="div" className="relative">
          <MenuButton
            className={`btn-icon ${state.callout ? 'bg-gray-100 dark:bg-gray-700' : ''}`}
            aria-label={t('helpAdmin.callout', { defaultValue: 'Note box' })}
            title={t('helpAdmin.callout', { defaultValue: 'Note box' })}
            onMouseDown={(e: React.MouseEvent) => e.preventDefault()}
          >
            <CalloutIcon size={16} />
            <ChevronDown size={12} />
          </MenuButton>
          <MenuItems anchor="bottom start" className={menuPanel} style={{ boxShadow: 'var(--apb-shadow-float)' }}>
            {CALLOUTS.map(({ kind, icon: Icon, label }) => (
              <MenuItem key={kind}>
                <button type="button" className={`${menuItems} inline-flex items-center gap-2`} onClick={() => chain().setCallout(kind).run()}>
                  <Icon size={14} aria-hidden="true" />
                  {label}
                </button>
              </MenuItem>
            ))}
            {state.callout && (
              <MenuItem>
                <button type="button" className={menuItems} onClick={() => chain().unsetCallout().run()}>
                  {t('helpAdmin.calloutRemove', { defaultValue: 'Remove note box' })}
                </button>
              </MenuItem>
            )}
          </MenuItems>
        </Menu>
        <ToolButton
          label={t('helpAdmin.rolesSection', { defaultValue: 'Visible to roles' })}
          active={state.roles}
          onClick={() => (state.roles ? chain().unsetRoleSection().run() : chain().setRoleSection().run())}
        >
          <ShieldCheck size={16} />
        </ToolButton>
        <Divider />
        <ToolButton label={t('helpAdmin.code', { defaultValue: 'Code' })} active={state.code} onClick={() => chain().toggleCodeBlock().run()}>
          <Code size={16} />
        </ToolButton>
        <ToolButton label={t('helpAdmin.divider', { defaultValue: 'Divider' })} onClick={() => chain().setHorizontalRule().run()}>
          <Minus size={16} />
        </ToolButton>
        <Divider />
        <ToolButton label={t('helpAdmin.undo', { defaultValue: 'Undo' })} disabled={!state.canUndo} onClick={() => chain().undo().run()}>
          <Undo2 size={16} />
        </ToolButton>
        <ToolButton label={t('helpAdmin.redo', { defaultValue: 'Redo' })} disabled={!state.canRedo} onClick={() => chain().redo().run()}>
          <Redo2 size={16} />
        </ToolButton>
        <input ref={file} type="file" accept={IMAGE_TYPES.join(',')} className="hidden" onChange={e => pickImage(e.target.files?.[0])} />
      </div>

      {linking !== null && (
        <div className="flex items-center gap-2" style={{ padding: '0 12px 8px' }}>
          <input
            autoFocus
            className="input flex-1"
            value={linking}
            placeholder="https://… /help/…"
            aria-label={t('helpAdmin.linkAddress', { defaultValue: 'Link address' })}
            onChange={e => setLinking(e.target.value)}
            onKeyDown={e => {
              if (e.key === 'Enter') {
                e.preventDefault();
                applyLink();
              }
              if (e.key === 'Escape') {
                e.preventDefault();
                setLinking(null);
                setProblem(null);
              }
            }}
          />
          <button type="button" className="btn-primary btn-sm" onClick={applyLink}>
            {t('helpAdmin.apply', { defaultValue: 'Apply' })}
          </button>
          {state.link && (
            <button
              type="button"
              className="btn-ghost btn-sm"
              onClick={() => {
                chain().extendMarkRange('link').unsetLink().run();
                setLinking(null);
              }}
            >
              {t('helpAdmin.unlink', { defaultValue: 'Remove link' })}
            </button>
          )}
        </div>
      )}
      {(problem || uploading) && (
        <p
          role={problem ? 'alert' : 'status'}
          className={problem ? 'text-red-700 dark:text-red-300' : ''}
          style={{ padding: '0 12px 8px', fontSize: '12px', color: problem ? undefined : 'var(--apb-muted)' }}
        >
          {problem || t('helpAdmin.uploading', { defaultValue: 'Uploading image…' })}
        </p>
      )}
    </div>
  );
}
