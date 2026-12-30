import { useState } from 'react';
import { Star } from 'lucide-react';

export default function RatingStars({ value = 0, onChange, readonly = false, size = 'md' }) {
  const [hovered, setHovered] = useState(0);
  const activeValue = hovered || value;

  const sizeClass = size === 'sm' ? 'h-4 w-4' : size === 'lg' ? 'h-7 w-7' : 'h-5 w-5';

  return (
    <div className="inline-flex items-center gap-1" role="group" aria-label="Movie rating">
      {[1, 2, 3, 4, 5].map((star) => {
        const filled = star <= activeValue;
        return (
          <button
            key={star}
            type="button"
            disabled={readonly}
            onClick={() => !readonly && onChange && onChange(star)}
            onMouseEnter={() => !readonly && setHovered(star)}
            onMouseLeave={() => !readonly && setHovered(0)}
            className={`transition-transform ${
              readonly ? 'cursor-default' : 'cursor-pointer hover:scale-110'
            }`}
            aria-label={`Rate ${star} out of 5 stars`}
          >
            <Star
              className={`${sizeClass} ${
                filled ? 'fill-amber-400 text-amber-400' : 'text-slate-600'
              }`}
            />
          </button>
        );
      })}
    </div>
  );
}
