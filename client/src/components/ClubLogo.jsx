import { useState } from "react";
import '../styles/components/club-logo.css'

export default function ClubLogo({ name, logoUrl, size = 96 }) {
    const [failedUrl, setFailedUrl] = useState(null);

    if (logoUrl && logoUrl !== failedUrl) {
        return (
            <img className="club-logo" 
                src={logoUrl} 
                alt={`${name} logo`} 
                width={size} height={size} 
                onError={() => setFailedUrl(logoUrl)}
            />
        );
    }

    return (
        <div 
            className="club-logo club-logo-placeholder" 
            style={{ width: size, height: size, fontSize: size * 0.4 }} 
            aria-hidden="true"
        >
            {name.trim().charAt(0).toUpperCase()}
        </div>
    );
}