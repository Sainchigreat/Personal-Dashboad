import { useId, useState, type InputHTMLAttributes } from "react";
import { Eye, EyeOff } from "lucide-react";

export default function PasswordField({
  label = "Password",
  ...props
}: InputHTMLAttributes<HTMLInputElement> & { label?: string }) {
  const id = useId();
  const [visible, setVisible] = useState(false);
  const Icon = visible ? EyeOff : Eye;
  const action = visible ? "Hide password" : "Show password";
  return (
    <div className="password-field">
      <label htmlFor={id}>{label}</label>
      <div>
        <input
          id={id}
          name="password"
          {...props}
          type={visible ? "text" : "password"}
        />
        <button
          type="button"
          aria-controls={id}
          aria-label={action}
          title={action}
          onClick={() => setVisible((value) => !value)}
        >
          <Icon size={18} aria-hidden="true" />
        </button>
      </div>
    </div>
  );
}
