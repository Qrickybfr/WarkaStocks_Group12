"use client";

import { useEffect } from "react";
import { X } from "lucide-react";

interface TermsModalProps {
    isOpen: boolean;
    onClose: () => void;
}

export default function TermsModal({
    isOpen,
    onClose,
}: TermsModalProps) {
    useEffect(() => {
        if (!isOpen) return;

        const handleEscape = (event: KeyboardEvent) => {
            if (event.key === "Escape") {
                onClose();
            }
        };

        document.addEventListener("keydown", handleEscape);

        return () => {
            document.removeEventListener("keydown", handleEscape);
        };
    }, [isOpen, onClose]);

    if (!isOpen) return null;

    return (
        <div
            className="fixed inset-0 z-[100] flex items-center justify-center bg-black/60 p-4"
            onClick={onClose}
        >
            <div
                role="dialog"
                aria-modal="true"
                aria-labelledby="terms-title"
                className="relative max-h-[85vh] w-full max-w-3xl overflow-hidden rounded-2xl bg-white shadow-2xl"
                onClick={(event) => event.stopPropagation()}
            >
                {/* Header */}
                <div className="flex items-center justify-between border-b px-6 py-5">
                    <div>
                        <h2
                            id="terms-title"
                            className="text-xl font-bold text-gray-900"
                        >
                            Warka Stocks Terms of Service
                        </h2>

                        <p className="mt-1 text-sm text-gray-500">
                            Last updated 15 December 2026
                        </p>
                    </div>

                    <button
                        type="button"
                        onClick={onClose}
                        aria-label="Close terms"
                        className="rounded-full p-2 text-gray-500 hover:bg-gray-100"
                    >
                        <X size={22} />
                    </button>
                </div>

                {/* Scrollable content */}
                <div className="max-h-[65vh] overflow-y-auto px-6 py-5 text-sm leading-7 text-gray-700">
                    <h3 className="mb-3 text-lg font-semibold text-gray-900">
                        Terms of Service
                    </h3>

                    <ol className="list-decimal space-y-3 pl-5">
                        <li>
                            <strong>About these terms.</strong> These apply to every
                            business that registers and every user it adds. By applying,
                            you confirm you&apos;re allowed to accept them for the business.
                        </li>

                        <li>
                            <strong>Registration and approval.</strong> Information and
                            documents must be true, current and yours to share.
                            Applications are reviewed before use, and we may ask for more
                            information or reject them.
                        </li>

                        <li>
                            <strong>Accounts and roles.</strong> The Owner decides who
                            has access and in which role, and should deactivate people
                            who leave. Keep passwords private. you&apos;re responsible for
                            activity on your accounts, so report misuse quickly.
                        </li>

                        <li>
                            <strong>Your data.</strong> Your business owns the records it
                            enters. We use them to run, secure and support the service,
                            and handle personal data under Ethiopian law. Only enter
                            details you&apos;re allowed to collect. We don&apos;t sell your data,
                            but may disclose it when the law requires.
                        </li>

                        <li>
                            <strong>AI features.</strong> Photo import, restock
                            suggestions and chat can be wrong, so check results before
                            acting on them. Your photos and questions may be processed
                            by a third-party AI provider.
                        </li>

                        <li>
                            <strong>Availability.</strong> We don&apos;t guarantee the service
                            is always available or error-free. Selling and receiving
                            don&apos;t work offline. Keep copies of important records.
                        </li>

                        <li>
                            <strong>Suspension and ending use.</strong> We may suspend a
                            business that breaks these terms, gives false information or
                            puts the service at risk, and it can ask for a review. You
                            may stop at any time and request a copy or deletion of your
                            data, unless the law requires us to keep it.
                        </li>

                        <li>
                            <strong>Responsibility.</strong> You&apos;re responsible for your
                            business decisions, accounting and taxes. As far as the law
                            allows, we aren&apos;t liable for lost profit or indirect loss.
                        </li>

                        <li>
                            <strong>Changes and law.</strong> We&apos;ll tell you about
                            important changes before they take effect. Ethiopian law
                            applies.
                        </li>
                    </ol>

                    <hr className="my-6" />

                    <h3 className="mb-3 text-lg font-semibold text-gray-900">
                        Acceptable Use Policy
                    </h3>

                    <p className="mb-3">You must not:</p>

                    <ul className="list-disc space-y-2 pl-5">
                        <li>
                            Use the service for illegal goods or activity, or record
                            false sales or stock to deceive anyone.
                        </li>

                        <li>
                            Upload forged documents or pretend to be another person or
                            business.
                        </li>

                        <li>
                            Access another business&apos;s data, bypass role permissions, or
                            test security without written permission.
                        </li>

                        <li>
                            Upload harmful software or overload the service with
                            automated requests.
                        </li>

                        <li>Share one login between several people.</li>
                    </ul>

                    <p className="mt-4">
                        If these rules are broken, we may remove content, suspend
                        users or the business, and report unlawful activity to the
                        authorities.
                    </p>
                </div>

                {/* Footer */}
                <div className="flex justify-end border-t px-6 py-4">
                    <button
                        type="button"
                        onClick={onClose}
                        className="rounded-lg bg-gray-900 px-6 py-2.5 text-sm font-medium text-white hover:bg-gray-700"
                    >
                        Close
                    </button>
                </div>
            </div>
        </div>
    );
}