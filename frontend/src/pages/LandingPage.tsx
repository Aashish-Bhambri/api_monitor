
const Navbar = () => {
    const menu: { name: string }[] = [
        { name: 'Product' },
        { name: 'Docs' },
        { name: 'Pricing' },
        { name: 'Changelog' },
    ]
    return (
        <div className='flex justify-between'>
            <div className='flex'>
                <span>API MONITOR</span>
                <div className='flex gap-6'>
                    {menu.map((item) => (
                        <div key={item.name}>{item.name}</div>
                    ))
                    }
                </div>
            </div>
            <div>
                <button>Sign in </button>
                <button>Start Monitoring</button>
            </div>
        </div>
    )
}

const LandingPage = () => {
    return (
        <div className='max-w-[1180px] px-6'>
            <Navbar />
        </div>
    )
}

export default LandingPage