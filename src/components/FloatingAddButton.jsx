import { useNavigate } from "react-router-dom";

export default function FloatingAddButton() {
  const navigate = useNavigate();

  return (
    <button
      onClick={() => navigate("/add")}
      aria-label="Add Expense"
      className="
        fixed bottom-6 right-6
        md:bottom-8 md:right-8
        z-50
        w-14 h-14 rounded-full
        bg-teal-500 text-white hover:bg-teal-600 dark:bg-teal-300 dark:text-slate-950 dark:hover:bg-teal-200
        shadow-lg
        flex items-center justify-center
        active:scale-95 transition
      "
    >
      {/* Horizontal line */}
      <span className="absolute w-6 h-[3px] bg-current rounded-full" />

      {/* Vertical line */}
      <span className="absolute w-[3px] h-6 bg-current rounded-full" />
    </button>
  );
}
