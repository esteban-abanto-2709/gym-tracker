"use client";

import { useTranslations } from "next-intl";
import { useState, useRef, useEffect } from "react";
import type { Exercise } from "@/lib/types";
import { Search, Plus, Dumbbell, X } from "lucide-react";
import { TikTokButton } from "./TikTokButton";
import { Button } from "@/components/base/button";
import { cn } from "@/lib/utils";

interface ExerciseComboboxProps {
  exercises: Exercise[];
  loadingExercises: boolean;
  selectedExercise: Exercise | null;
  search: string;
  onSearchChange: (value: string) => void;
  onSelect: (exercise: Exercise) => void;
  onClearSelection: () => void;
  onCreateClick: () => void;
}

export function ExerciseCombobox({
  exercises,
  loadingExercises,
  selectedExercise,
  search,
  onSearchChange,
  onSelect,
  onClearSelection,
  onCreateClick,
}: ExerciseComboboxProps) {
  const t = useTranslations("exercises");
  const [isOpen, setIsOpen] = useState(false);
  const wrapperRef = useRef<HTMLDivElement>(null);
  const inputRef = useRef<HTMLInputElement>(null);

  // Click outside to close
  useEffect(() => {
    function handleClickOutside(event: MouseEvent) {
      if (
        wrapperRef.current &&
        !wrapperRef.current.contains(event.target as Node)
      ) {
        setIsOpen(false);
      }
    }
    document.addEventListener("mousedown", handleClickOutside);
    return () => document.removeEventListener("mousedown", handleClickOutside);
  }, []);

  return (
    <div className="space-y-2 relative" ref={wrapperRef}>
      <label className="kicker text-muted-foreground text-4xs ml-1">
        {t("label")} <span className="text-primary">*</span>
      </label>

      {selectedExercise && !isOpen ? (
        <div
          className="relative flex items-center justify-between bg-card border-2 border-primary rounded-2xl p-3 cursor-pointer hover:bg-muted/50 transition-colors animate-fade-in"
          onClick={() => {
            onSearchChange("");
            setIsOpen(true);
          }}
        >
          <div className="flex items-center gap-4">
            <div className="p-3 bg-linear-to-br from-brand-start to-brand-end rounded-xl text-primary-foreground shadow-lg shadow-primary/20">
              <Dumbbell className="w-6 h-6" />
            </div>
            <div className="flex flex-col">
              <span className="font-bold text-lg text-foreground leading-tight">
                {selectedExercise.name}
              </span>
            </div>
          </div>
          <Button
            variant="remove"
            size="icon-round"
            type="button"
            onClick={(e) => {
              e.stopPropagation();
              onClearSelection();
              onSearchChange("");
              setIsOpen(true);
            }}
            aria-label={t("clearSelection")}
            className="mr-1"
          >
            <X className="w-5 h-5" />
          </Button>
          <TikTokButton
            query={selectedExercise.name}
            className="absolute -bottom-4 right-14"
          />
        </div>
      ) : (
        <div
          className={cn(
            "relative flex items-center bg-card border-2 transition-all rounded-2xl",
            isOpen
              ? "border-primary ring-2 ring-primary/20"
              : "border-input hover:border-primary/50",
            "animate-slide-in-right [animation-delay:0.1s]",
          )}
        >
          <Search
            className={cn(
              "w-5 h-5 ml-4 shrink-0 transition-colors",
              isOpen ? "text-primary" : "text-muted-foreground",
            )}
          />
          <input
            ref={inputRef}
            type="text"
            autoFocus={isOpen}
            placeholder={
              loadingExercises
                ? t("loading")
                : selectedExercise
                  ? t("searchOther")
                  : t("searchOrCreate")
            }
            disabled={loadingExercises}
            className="w-full bg-transparent px-3 py-4 focus:outline-none text-foreground text-lg disabled:opacity-50 placeholder:text-muted-foreground/70"
            value={search}
            onChange={(e) => {
              onSearchChange(e.target.value);
              if (!isOpen) setIsOpen(true);
            }}
            onClick={() => setIsOpen(true)}
          />
          {search && (
            <button
              type="button"
              onClick={(e) => {
                e.preventDefault();
                onSearchChange("");
                inputRef.current?.focus();
              }}
              aria-label={t("clearSearch")}
              className="mr-3 p-1.5 rounded-full bg-muted text-muted-foreground hover:text-foreground hover:bg-border transition-colors object-contain z-10"
            >
              <X className="w-4 h-4" />
            </button>
          )}
        </div>
      )}

      {/* Dropdown */}
      {isOpen && (
        <div className="absolute top-[calc(100%+0.5rem)] left-0 right-0 bg-card border-2 border-border rounded-2xl shadow-xl shadow-black/40 overflow-hidden z-50 animate-in fade-in slide-in-from-top-2">
          <div className="max-h-60 overflow-y-auto overscroll-contain">
            {exercises.length > 0 ? (
              <div className="p-2 space-y-1">
                {exercises.map((ex) => (
                  <button
                    key={ex.id}
                    type="button"
                    className="w-full text-left px-4 py-3 rounded-xl hover:bg-muted font-medium transition-colors flex items-center justify-between group"
                    onClick={() => {
                      onSelect(ex);
                      onSearchChange(ex.name);
                      setIsOpen(false);
                    }}
                  >
                    <span className="truncate pr-2">{ex.name}</span>
                    {ex.createdById && (
                      <span className="kicker shrink-0 text-4xs text-muted-foreground">
                        {t("unofficial")}
                      </span>
                    )}
                  </button>
                ))}
              </div>
            ) : null}

            {/* Create button always at the bottom */}
            <div className="p-2 border-t border-border bg-muted/30">
              <button
                type="button"
                onClick={() => {
                  setIsOpen(false);
                  onCreateClick();
                }}
                className="w-full flex items-center gap-3 px-4 py-3 rounded-xl hover:bg-primary/10 text-primary transition-colors font-bold text-left"
              >
                <Plus className="w-4 h-4 shrink-0" strokeWidth={3} />
                <span className="truncate">
                  {t("create", { name: search || t("newName") })}
                </span>
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
