import ReactMarkdown from "react-markdown";

export default function Md({ text }: { text: string }) {
  return (
    <div
      className="[&_h2]:mt-5 [&_h2]:mb-1 [&_h2]:text-lg [&_h2]:font-semibold [&_p]:my-2 [&_ul]:my-2 [&_ul]:list-disc [&_ul]:pl-5 [&_ol]:my-2 [&_ol]:list-decimal [&_ol]:pl-5 [&_pre]:my-2 [&_pre]:overflow-x-auto [&_pre]:rounded [&_pre]:bg-gray-800 [&_pre]:p-3 [&_code]:text-sm [&_strong]:font-semibold"
    >
      <ReactMarkdown>{text}</ReactMarkdown>
    </div>
  );
}