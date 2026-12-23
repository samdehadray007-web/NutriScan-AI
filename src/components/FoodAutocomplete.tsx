import React, { useEffect, useId, useMemo, useRef, useState } from 'react';
import { Plus, Search } from 'lucide-react';
import { LocalFoodItem } from '../types/nutrition';
import { searchLocalFoods } from '../data/localFoods';
import { scaleNutrition } from '../utils/nutritionMath';

interface FoodAutocompleteProps {
  value: string;
  onChange: (value: string) => void;
  onSelectFood?: (food: LocalFoodItem) => void;
  onSubmitCustom?: (rawText: string) => void;
  placeholder?: string;
  showMacros?: boolean;
  maxResults?: number;
  allowCustomLabel?: string;
  inputClassName?: string;
  ariaLabel?: string;
}

export const FoodAutocomplete: React.FC<FoodAutocompleteProps> = ({
  value,
  onChange,
  onSelectFood,
  onSubmitCustom,
  placeholder = 'Search food (e.g. pota, paneer, egg)...',
  showMacros = true,
  maxResults = 7,
  allowCustomLabel,
  inputClassName = '',
  ariaLabel = 'Search food',
}) => {
  const listId = useId();
  const wrapperRef = useRef<HTMLDivElement | null>(null);
  const [debouncedQuery, setDebouncedQuery] = useState(value);
  const [open, setOpen] = useState(false);
  const [activeIndex, setActiveIndex] = useState(-1);

  useEffect(() => {
    const t = setTimeout(() => setDebouncedQuery(value), 130);
    return () => clearTimeout(t);
  }, [value]);

  useEffect(() => {
    const onDocPointer = (e: PointerEvent) => {
      if (wrapperRef.current && !wrapperRef.current.contains(e.target as Node)) {
        setOpen(false);
      }
    };
    document.addEventListener('pointerdown', onDocPointer);
    return () => document.removeEventListener('pointerdown', onDocPointer);
  }, []);

  const suggestions = useMemo(() => {
    const q = debouncedQuery.trim();
    if (!q) return [];
    return searchLocalFoods(q).slice(0, maxResults);
  }, [debouncedQuery, maxResults]);

  const showCustomOption =
    Boolean(onSubmitCustom) &&
    value.trim().length >= 2 &&
    !suggestions.some((s) => s.name.toLowerCase() === value.trim().toLowerCase());

  const totalItems = suggestions.length + (showCustomOption ? 1 : 0);

  const selectFood = (food: LocalFoodItem) => {
    setOpen(false);
    setActiveIndex(-1);
    if (onSelectFood) {
      onSelectFood(food);
    } else {
      onChange(food.name);
    }
  };

  const selectCustom = () => {
    const clean = value.trim();
    if (!clean || !onSubmitCustom) return;
    setOpen(false);
    setActiveIndex(-1);
    onSubmitCustom(clean);
  };

  const handleKeyDown = (e: React.KeyboardEvent<HTMLInputElement>) => {
    if (e.key === 'Escape') {
      setOpen(false);
      setActiveIndex(-1);
      return;
    }
    if (e.key === 'ArrowDown') {
      e.preventDefault();
      if (!open) setOpen(true);
      if (totalItems > 0) setActiveIndex((prev) => (prev + 1) % totalItems);
      return;
    }
    if (e.key === 'ArrowUp') {
      e.preventDefault();
      if (totalItems > 0) setActiveIndex((prev) => (prev <= 0 ? totalItems - 1 : prev - 1));
      return;
    }
    if (e.key === 'Enter') {
      if (open && activeIndex >= 0 && activeIndex < suggestions.length) {
        e.preventDefault();
        selectFood(suggestions[activeIndex]);
      } else if (open && showCustomOption && activeIndex === suggestions.length) {
        e.preventDefault();
        selectCustom();
      } else if (onSubmitCustom && value.trim()) {
        e.preventDefault();
        selectCustom();
      }
    }
  };

  const isDropdownVisible = open && value.trim().length > 0 && totalItems > 0;

  return (
    <div ref={wrapperRef} className="relative w-full">
      <div className="relative">
        <Search className="w-3.5 h-3.5 text-zinc-500 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
        <input
          type="text"
          role="combobox"
          aria-expanded={isDropdownVisible}
          aria-controls={listId}
          aria-autocomplete="list"
          aria-label={ariaLabel}
          value={value}
          onFocus={() => setOpen(true)}
          onChange={(e) => {
            onChange(e.target.value);
            setOpen(true);
            setActiveIndex(-1);
          }}
          onKeyDown={handleKeyDown}
          placeholder={placeholder}
          className={`w-full h-10 pl-8.5 pr-3 rounded-xl bg-zinc-900 border border-zinc-800 text-xs text-zinc-100 placeholder:text-zinc-500 focus:border-emerald-500 focus:outline-none transition-colors ${inputClassName}`}
        />
      </div>

      {isDropdownVisible && (
        <ul
          id={listId}
          role="listbox"
          className="absolute z-50 left-0 right-0 mt-1.5 rounded-2xl bg-[#18181f] border border-zinc-700/90 shadow-2xl overflow-hidden max-h-60 overflow-y-auto divide-y divide-zinc-800/70"
        >
          {suggestions.map((food, idx) => {
            const serving = scaleNutrition(food.per100g, food.defaultServingGrams);
            const isHighlighted = idx === activeIndex;
            return (
              <li key={food.id} role="option" aria-selected={isHighlighted}>
                <button
                  type="button"
                  onPointerDown={(e) => {
                    e.preventDefault();
                    e.stopPropagation();
                  }}
                  onMouseDown={(e) => e.preventDefault()}
                  onClick={() => selectFood(food)}
                  className={`w-full px-3 py-2.5 flex items-center justify-between gap-2 text-left transition-colors cursor-pointer ${
                    isHighlighted ? 'bg-emerald-500/20 text-zinc-50' : 'hover:bg-zinc-800/80 text-zinc-100'
                  }`}
                >
                  <div className="min-w-0">
                    <div className="text-xs font-medium truncate">{food.name}</div>
                    {showMacros && (
                      <div className="text-[10px] text-zinc-400 tabular-nums mt-0.5">
                        {food.servingLabel} · {serving.protein}P · {serving.carbs}C · {serving.fat}F
                      </div>
                    )}
                  </div>
                  {showMacros && (
                    <span className="text-[11px] font-semibold tabular-nums text-emerald-400 shrink-0">
                      {serving.calories} kcal
                    </span>
                  )}
                </button>
              </li>
            );
          })}

          {showCustomOption && (
            <li role="option" aria-selected={activeIndex === suggestions.length}>
              <button
                type="button"
                onPointerDown={(e) => {
                  e.preventDefault();
                  e.stopPropagation();
                }}
                onMouseDown={(e) => e.preventDefault()}
                onClick={selectCustom}
                className={`w-full px-3 py-2.5 flex items-center gap-2 text-left text-xs transition-colors cursor-pointer ${
                  activeIndex === suggestions.length
                    ? 'bg-emerald-500/20 text-emerald-200'
                    : 'hover:bg-zinc-800/80 text-emerald-300'
                }`}
              >
                <Plus className="w-3.5 h-3.5 shrink-0" />
                <span className="truncate">
                  {allowCustomLabel || `Add custom "${value.trim()}"`}
                </span>
              </button>
            </li>
          )}
        </ul>
      )}
    </div>
  );
};
