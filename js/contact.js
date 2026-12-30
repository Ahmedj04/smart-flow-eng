/* Contact Us form: submit to our server, preserving details on failure. */
(() => {
    'use strict';
    const form = document.getElementById('contactForm');
    if (!form) return;
    const submit = form.querySelector('button[type="submit"]');
    const status = document.getElementById('contact-form-status');
    const endpoint = form.getAttribute('action');
    const originalLabel = submit.innerHTML;
    const enquiryType = form.elements.namedItem('service');
    const enquiryMessage = form.elements.namedItem('message');
    const defaultPlaceholder = enquiryMessage.placeholder;
    let sending = false;

    // Preserve older enquiry links and preselect options from the current list.
    if (typeof window !== 'undefined' && window.location) {
        const legacyRoutes = {
            support: 'project',
            'engineering-support': 'project',
            upgrade: 'project'
        };
        const route = new URLSearchParams(window.location.search).get('enquiry');
        const choice = Object.prototype.hasOwnProperty.call(legacyRoutes, route) ? legacyRoutes[route] : route;
        if (choice && Array.from(enquiryType.options).some(option => option.value === choice)) {
            enquiryType.value = choice;
        }
    }

    function updateMessagePrompt() {
        enquiryMessage.placeholder = enquiryType.value === 'kosmek'
            ? 'Describe the part, operation and what is going wrong. Include hole size, machine or robot details and timing if known.'
            : defaultPlaceholder;
    }

    enquiryType.addEventListener('change', updateMessagePrompt);
    updateMessagePrompt();

    function showStatus(message, kind) {
        status.textContent = message;
        status.dataset.kind = kind;
        status.hidden = false;
    }

    form.addEventListener('submit', async event => {
        event.preventDefault();
        if (sending || !form.reportValidity()) return;
        const payload = Object.fromEntries(new FormData(form));
        payload.newsletter = form.elements.namedItem('newsletter').checked;
        sending = true;
        submit.disabled = true;
        submit.textContent = 'Sending your message…';
        form.setAttribute('aria-busy', 'true');
        showStatus('Sending your message to Smart Flow Engineering…', 'info');
        const controller = new AbortController();
        const timeout = setTimeout(() => controller.abort(), 20000);
        try {
            const tokenResponse = await fetch(endpoint, {
                credentials: 'same-origin', cache: 'no-store', signal: controller.signal,
                headers: { 'Accept': 'application/json' }
            });
            if (!tokenResponse.ok) throw new Error('unavailable');
            const tokenData = await tokenResponse.json();
            if (typeof tokenData.token !== 'string') throw new Error('unavailable');
            payload.csrf = tokenData.token;

            const response = await fetch(endpoint, {
                method: 'POST', credentials: 'same-origin', signal: controller.signal,
                headers: { 'Content-Type': 'application/json', 'Accept': 'application/json' },
                body: JSON.stringify(payload)
            });
            const result = await response.json();
            if (!response.ok || result.success !== true || typeof result.reference !== 'string') {
                showStatus(typeof result.message === 'string' ? result.message : 'We couldn’t send your message. Please try again or call +44 1234 440 530.', 'error');
                const fields = result.errors && typeof result.errors === 'object' ? Object.keys(result.errors) : [];
                if (fields.length) form.elements.namedItem(fields[0])?.focus();
                else status.focus();
                return;
            }
            form.reset();
            updateMessagePrompt();
            showStatus('Thank you. Your message has been submitted to Smart Flow Engineering.', 'success');
            status.focus();
            if (payload.service === 'kosmek') {
                window.gtag?.('event', 'generate_lead', { lead_type: 'kosmek_application' });
            }
        } catch (_) {
            showStatus('We couldn’t confirm that your message was sent. Your details are still here. Please try again or call +44 1234 440 530.', 'error');
            status.focus();
        } finally {
            clearTimeout(timeout);
            sending = false;
            submit.disabled = false;
            submit.innerHTML = originalLabel;
            form.removeAttribute('aria-busy');
        }
    });
})();
