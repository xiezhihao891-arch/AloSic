import { splitChemDisplay } from "@shared/format";

/** Renders one inline run so subscripts stay inside the text, even inside flex buttons. */
export default function ChemText({ text }: { text: string }) {
  const parts = splitChemDisplay(text);
  return (
    <span>
      {parts.map((part, index) => {
        if (part.sub) return <sub key={index}>{part.text}</sub>;
        if (part.sup) return <sup key={index}>{part.text}</sup>;
        return <span key={index}>{part.text}</span>;
      })}
    </span>
  );
}
