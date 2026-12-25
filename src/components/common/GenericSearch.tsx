import RegionSelect from './RegionSelect.tsx';



export default function GenericSearch() {

    return (
        <>
            <input
                type="text"
                name="username"
                placeholder="Game Name#Tag"
                autoComplete="on"
                id="nameInput"
                aria-label="Riot ID (Game Name#Tag)"
            />
            <RegionSelect />
        </>
    )
}
