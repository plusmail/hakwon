import { useEditor, EditorContent } from "@tiptap/react";
import StarterKit from "@tiptap/starter-kit";
import Underline from "@tiptap/extension-underline";
import Image from "@tiptap/extension-image";
import { useEffect, useRef } from "react";
import "./RichEditor.css";

const UPLOAD_URL = "http://localhost:4000/api/upload-image";

async function uploadImageFile(file) {
  const fd = new FormData();
  fd.append("image", file);
  const res = await fetch(UPLOAD_URL, { method: "POST", body: fd });
  if (!res.ok) throw new Error("이미지 업로드 실패");
  const { url } = await res.json();
  return `http://localhost:4000${url}`;
}

export default function RichEditor({ value, onChange }) {
  const prevValueRef = useRef(value);
  const fileInputRef = useRef(null);

  const editor = useEditor({
    extensions: [
      StarterKit,
      Underline,
      Image.configure({ inline: false, allowBase64: true }),
    ],
    content: value || "",
    onUpdate: ({ editor }) => {
      const html = editor.getHTML();
      prevValueRef.current = html;
      onChange(html);
    },
    editorProps: {
      handleDrop(view, event, _slice, moved) {
        if (moved) return false;
        const files = Array.from(event.dataTransfer?.files || []).filter(f =>
          f.type.startsWith("image/")
        );
        if (!files.length) return false;
        event.preventDefault();
        files.forEach(file => insertImageFile(file, view));
        return true;
      },
      handlePaste(view, event) {
        const files = Array.from(event.clipboardData?.files || []).filter(f =>
          f.type.startsWith("image/")
        );
        if (!files.length) return false;
        event.preventDefault();
        files.forEach(file => insertImageFile(file, view));
        return true;
      },
    },
  });

  async function insertImageFile(file, view) {
    try {
      const url = await uploadImageFile(file);
      const { state, dispatch } = view ?? editor.view;
      const node = state.schema.nodes.image.create({ src: url });
      const tr = state.tr.replaceSelectionWith(node);
      dispatch(tr);
    } catch (err) {
      alert("이미지 업로드에 실패했습니다: " + err.message);
    }
  }

  async function handleFileInput(e) {
    const files = Array.from(e.target.files || []).filter(f =>
      f.type.startsWith("image/")
    );
    e.target.value = "";
    for (const file of files) {
      await insertImageFile(file, null);
    }
  }

  useEffect(() => {
    if (!editor) return;
    if (value !== prevValueRef.current) {
      prevValueRef.current = value;
      if (editor.getHTML() !== value) {
        editor.commands.setContent(value || "", false);
      }
    }
  }, [value, editor]);

  if (!editor) return null;

  function tb(label, action, active, title) {
    return (
      <button
        key={label}
        type="button"
        title={title}
        className={`re-btn${active ? " re-active" : ""}`}
        onMouseDown={e => { e.preventDefault(); action(); }}
      >
        {label}
      </button>
    );
  }

  return (
    <div className="re-wrap">
      <div className="re-toolbar">
        {tb("B",   () => editor.chain().focus().toggleBold().run(),           editor.isActive("bold"),          "굵게")}
        {tb("I",   () => editor.chain().focus().toggleItalic().run(),         editor.isActive("italic"),        "기울임")}
        {tb("U",   () => editor.chain().focus().toggleUnderline().run(),      editor.isActive("underline"),     "밑줄")}
        {tb("S",   () => editor.chain().focus().toggleStrike().run(),         editor.isActive("strike"),        "취소선")}
        <span className="re-sep" />
        {tb("H2",  () => editor.chain().focus().toggleHeading({ level: 2 }).run(), editor.isActive("heading", { level: 2 }), "제목2")}
        {tb("H3",  () => editor.chain().focus().toggleHeading({ level: 3 }).run(), editor.isActive("heading", { level: 3 }), "제목3")}
        <span className="re-sep" />
        {tb("• 목록",  () => editor.chain().focus().toggleBulletList().run(),   editor.isActive("bulletList"),   "글머리 목록")}
        {tb("1. 목록", () => editor.chain().focus().toggleOrderedList().run(),  editor.isActive("orderedList"),  "번호 목록")}
        <span className="re-sep" />
        {tb("코드",   () => editor.chain().focus().toggleCode().run(),         editor.isActive("code"),         "인라인 코드")}
        {tb("코드블록", () => editor.chain().focus().toggleCodeBlock().run(),  editor.isActive("codeBlock"),    "코드 블록")}
        {tb("인용",   () => editor.chain().focus().toggleBlockquote().run(),   editor.isActive("blockquote"),   "인용")}
        <span className="re-sep" />
        <button
          type="button"
          className="re-btn re-img-btn"
          title="이미지 삽입 (클릭 또는 드래그&드롭, 붙여넣기 가능)"
          onMouseDown={e => { e.preventDefault(); fileInputRef.current?.click(); }}
        >
          🖼 이미지
        </button>
        <input
          ref={fileInputRef}
          type="file"
          accept="image/*"
          multiple
          hidden
          onChange={handleFileInput}
        />
      </div>
      <EditorContent editor={editor} className="re-content" />
      <div className="re-hint">이미지: 드래그&드롭 또는 Ctrl+V 붙여넣기 가능</div>
    </div>
  );
}
